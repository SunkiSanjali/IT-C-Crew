import bcrypt from 'bcryptjs';
import { randomBytes, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import database from '../database/connection.js';
import {
  authCookieName,
  getJwtSecret,
  sessionCookieOptions,
  tokenAudience,
  tokenIssuer,
  tokenLifetimeSeconds,
  requireRegistrationApproval,
} from '../config/auth.js';

const passwordSaltRounds = 12;
const googleOAuthClient = new OAuth2Client();
const invalidGoogleTokenMessages = [
  'Wrong number of segments in token:',
  "Can't parse token envelope:",
  "Can't parse token payload:",
  'No pem found for envelope:',
  'Invalid token signature:',
  'No issue time in token:',
  'No expiration time in token:',
  'iat field using invalid format',
  'exp field using invalid format',
  'Expiration time too far in future:',
  'Token used too early,',
  'Token used too late,',
  'Invalid issuer, expected one of',
  'Wrong recipient, payload audience',
];

function publicUser(user) {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    rollNumber: user.rollNumber,
    role: user.role,
    approvalStatus: user.approvalStatus,
  };
}

function issueSession(response, user) {
  const sessionId = randomUUID();
  const expiresAt = Date.now() + tokenLifetimeSeconds * 1000;
  database.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
  database.prepare(`
    INSERT INTO sessions (id, user_id, expires_at)
    VALUES (?, ?, ?)
  `).run(sessionId, user.id, expiresAt);
  const token = jwt.sign(
    { role: user.role },
    getJwtSecret(),
    {
      algorithm: 'HS256',
      audience: tokenAudience,
      expiresIn: tokenLifetimeSeconds,
      issuer: tokenIssuer,
      jwtid: sessionId,
      subject: String(user.id),
    },
  );
  response.cookie(authCookieName, token, sessionCookieOptions());
}

function isGoogleIdTokenFormat(idToken) {
  const segments = idToken.split('.');
  if (segments.length !== 3 || segments.some((segment) => !/^[A-Za-z0-9_-]+$/.test(segment))) {
    return false;
  }

  try {
    const header = JSON.parse(Buffer.from(segments[0], 'base64url').toString('utf8'));
    const payload = JSON.parse(Buffer.from(segments[1], 'base64url').toString('utf8'));
    return header.alg === 'RS256' && typeof header.kid === 'string' && payload !== null && typeof payload === 'object';
  } catch {
    return false;
  }
}

async function verifyGoogleIdentity(idToken, clientId) {
  try {
    const ticket = await googleOAuthClient.verifyIdToken({ idToken, audience: clientId });
    return ticket.getPayload() || null;
  } catch (error) {
    if (error instanceof Error && error.name === 'GaxiosError') {
      const verificationError = new Error('Google identity verification is temporarily unavailable.');
      verificationError.status = 503;
      throw verificationError;
    }
    if (
      error instanceof Error
      && invalidGoogleTokenMessages.some((message) => error.message.startsWith(message))
    ) {
      return null;
    }
    throw error;
  }
}

function registrationErrors(body) {
  const errors = {};
  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const rollNumber = typeof body.rollNumber === 'string' ? body.rollNumber.trim().toUpperCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (fullName.length < 2 || fullName.length > 80 || /[\u0000-\u001f\u007f]/.test(fullName)) {
    errors.fullName = 'Enter a name between 2 and 80 characters.';
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Enter a valid college email address.';
  }
  if (!/^[A-Z0-9][A-Z0-9./_-]{1,39}$/.test(rollNumber)) {
    errors.rollNumber = 'Use 2–40 letters, numbers, dots, slashes, dashes, or underscores.';
  }
  if (password.length < 12 || Buffer.byteLength(password, 'utf8') > 72) {
    errors.password = 'Use a password of at least 12 characters and no more than 72 UTF-8 bytes.';
  }

  return {
    errors,
    values: { fullName, email, rollNumber, password },
  };
}

export async function register(request, response) {
  const body = request.body && typeof request.body === 'object' && !Array.isArray(request.body)
    ? request.body
    : {};
  const { errors, values } = registrationErrors(body);

  if (Object.keys(errors).length) {
    return response.status(400).json({ error: 'Please correct the highlighted fields.', fields: errors });
  }

  const existingUser = database.prepare(`
    SELECT id FROM users
    WHERE email = ? OR roll_number = ?
  `).get(values.email, values.rollNumber);

  if (existingUser) {
    return response.status(409).json({ error: 'An account with that email or roll number already exists.' });
  }

  const passwordHash = await bcrypt.hash(values.password, passwordSaltRounds);
  const approvalStatus = requireRegistrationApproval ? 'pending' : 'approved';
  let result;
  try {
    result = database.prepare(`
      INSERT INTO users (full_name, email, roll_number, password_hash, role, approval_status)
      VALUES (?, ?, ?, ?, 'student', ?)
    `).run(values.fullName, values.email, values.rollNumber, passwordHash, approvalStatus);
  } catch (error) {
    if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return response.status(409).json({ error: 'An account with that email or roll number already exists.' });
    }
    throw error;
  }

  const user = database.prepare(`
    SELECT id, full_name AS fullName, email, roll_number AS rollNumber, role,
      approval_status AS approvalStatus
    FROM users
    WHERE id = ?
  `).get(Number(result.lastInsertRowid));
  database.prepare('INSERT OR IGNORE INTO student_profiles (user_id) VALUES (?)').run(user.id);

  if (approvalStatus === 'pending') {
    return response.status(202).json({
      approvalRequired: true,
      message: 'Your account was submitted for administrator approval.',
    });
  }

  issueSession(response, user);
  return response.status(201).json({ approvalRequired: false, user: publicUser(user) });
}

export async function login(request, response) {
  const email = typeof request.body?.email === 'string' ? request.body.email.trim().toLowerCase() : '';
  const password = typeof request.body?.password === 'string' ? request.body.password : '';

  if (!email || !password || Buffer.byteLength(password, 'utf8') > 72) {
    return response.status(400).json({ error: 'Enter your email and password.' });
  }

  const user = database.prepare(`
    SELECT id, full_name AS fullName, email, roll_number AS rollNumber,
      password_hash AS passwordHash, role, approval_status AS approvalStatus
    FROM users
    WHERE email = ?
  `).get(email);

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return response.status(401).json({ error: 'Email or password is incorrect.' });
  }
  if (user.approvalStatus === 'pending') {
    return response.status(403).json({ error: 'Your registration is awaiting administrator approval.' });
  }
  if (user.approvalStatus === 'rejected') {
    return response.status(403).json({ error: 'Your registration was not approved. Contact your class administrator.' });
  }

  issueSession(response, user);
  return response.json({ user: publicUser(user) });
}

export async function googleLogin(request, response) {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId) {
    return response.status(503).json({ error: 'Google sign-in is not configured for this application.' });
  }

  const idToken = typeof request.body?.credential === 'string' ? request.body.credential : '';
  if (!idToken || idToken.length > 8192) {
    return response.status(400).json({ error: 'A valid Google credential is required.' });
  }
  if (!isGoogleIdTokenFormat(idToken)) {
    return response.status(401).json({ error: 'Google could not verify this account. Try signing in again.' });
  }

  const identity = await verifyGoogleIdentity(idToken, clientId);
  if (
    !identity
    || identity.email_verified !== true
    || typeof identity.sub !== 'string'
    || typeof identity.email !== 'string'
    || identity.email.length > 254
    || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identity.email)
  ) {
    return response.status(401).json({ error: 'Google could not verify this account. Try signing in again.' });
  }

  const email = identity.email.trim().toLowerCase();
  const existingUser = database.prepare(`
    SELECT id, full_name AS fullName, email, roll_number AS rollNumber,
      role, approval_status AS approvalStatus
    FROM users
    WHERE email = ?
  `).get(email);

  if (existingUser) {
    if (existingUser.approvalStatus === 'pending') {
      return response.status(403).json({ error: 'Your registration is awaiting administrator approval.' });
    }
    if (existingUser.approvalStatus === 'rejected') {
      return response.status(403).json({ error: 'Your registration was not approved. Contact your class administrator.' });
    }
    issueSession(response, existingUser);
    return response.json({ user: publicUser(existingUser) });
  }

  const rollNumberInput = typeof request.body?.rollNumber === 'string'
    ? request.body.rollNumber.trim().toUpperCase()
    : '';
  const fullName = typeof request.body?.fullName === 'string'
    ? request.body.fullName.trim()
    : typeof identity.name === 'string'
      ? identity.name.trim().replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 80)
      : '';

  if (!rollNumberInput) {
    return response.json({
      needsEnrollment: true,
      profile: { fullName, email },
    });
  }

  const fields = {};
  if (fullName.length < 2 || fullName.length > 80 || /[\u0000-\u001f\u007f]/.test(fullName)) {
    fields.fullName = 'Enter a name between 2 and 80 characters.';
  }
  if (!/^[A-Z0-9][A-Z0-9./_-]{1,39}$/.test(rollNumberInput)) {
    fields.rollNumber = 'Use 2–40 letters, numbers, dots, slashes, dashes, or underscores.';
  }
  if (Object.keys(fields).length) {
    return response.status(400).json({ error: 'Please correct the highlighted fields.', fields });
  }

  const duplicateRollNumber = database.prepare('SELECT id FROM users WHERE roll_number = ?').get(rollNumberInput);
  if (duplicateRollNumber) {
    return response.status(409).json({
      error: 'An account with that roll number already exists. Sign in with the Google account linked to it or contact an administrator.',
    });
  }

  const passwordHash = await bcrypt.hash(randomBytes(48).toString('base64url'), passwordSaltRounds);
  const approvalStatus = requireRegistrationApproval ? 'pending' : 'approved';
  let result;
  try {
    result = database.prepare(`
      INSERT INTO users (full_name, email, roll_number, password_hash, role, approval_status)
      VALUES (?, ?, ?, ?, 'student', ?)
    `).run(fullName, email, rollNumberInput, passwordHash, approvalStatus);
  } catch (error) {
    if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return response.status(409).json({ error: 'An account with that email or roll number already exists.' });
    }
    throw error;
  }

  const user = database.prepare(`
    SELECT id, full_name AS fullName, email, roll_number AS rollNumber, role,
      approval_status AS approvalStatus
    FROM users
    WHERE id = ?
  `).get(Number(result.lastInsertRowid));
  database.prepare('INSERT OR IGNORE INTO student_profiles (user_id) VALUES (?)').run(user.id);

  if (approvalStatus === 'pending') {
    return response.status(202).json({
      approvalRequired: true,
      message: 'Your account was submitted for administrator approval.',
    });
  }

  issueSession(response, user);
  return response.status(201).json({ user: publicUser(user) });
}

export function currentUser(request, response) {
  return response.json({ user: publicUser(request.user) });
}

export function logout(request, response) {
  const token = request.cookies?.[authCookieName];
  if (token) {
    try {
      const claims = jwt.verify(token, getJwtSecret(), {
        algorithms: ['HS256'],
        audience: tokenAudience,
        issuer: tokenIssuer,
      });
      if (typeof claims !== 'string' && typeof claims.jti === 'string') {
        database.prepare('DELETE FROM sessions WHERE id = ?').run(claims.jti);
      }
    } catch (error) {
      if (!(error instanceof jwt.JsonWebTokenError)) throw error;
    }
  }

  const { maxAge: _maxAge, ...clearOptions } = sessionCookieOptions();
  response.clearCookie(authCookieName, clearOptions);
  return response.json({ message: 'Signed out successfully.' });
}
