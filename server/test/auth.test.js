import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';

let server;
let database;
let baseUrl;
let temporaryDirectory;

before(async () => {
  temporaryDirectory = mkdtempSync(join(tmpdir(), 'itc-connect-auth-'));
  process.env.DATABASE_PATH = join(temporaryDirectory, 'auth.sqlite');
  process.env.JWT_SECRET = randomBytes(48).toString('base64url');
  process.env.CLIENT_URL = 'http://localhost:5173';

  const [{ default: app }, { default: connection }] = await Promise.all([
    import('../src/app.js'),
    import('../src/database/connection.js'),
  ]);
  database = connection;
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
  if (database && database.open) database.close();
  if (temporaryDirectory) rmSync(temporaryDirectory, { recursive: true, force: true });
});

async function request(path, { method = 'GET', body, cookie, origin } = {}) {
  const headers = {};
  if (body) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;
  if (origin) headers.Origin = origin;
  return fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
}

function readSessionCookie(response) {
  const cookie = response.headers.getSetCookie().find((value) => value.startsWith('itc_session='));
  assert.ok(cookie, 'expected an authentication cookie');
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Lax/i);
  assert.match(cookie, /Path=\/api(?:;|$)/i);
  return cookie.split(';', 1)[0];
}

test('registration, authentication, uniqueness, roles, and logout', async () => {
  const registration = {
    fullName: 'Ananya Kulkarni',
    email: 'ananya@college.example',
    rollNumber: '24IT042',
    password: 'StrongPassword!42',
    role: 'admin',
  };

  const anonymousResponse = await request('/api/auth/me');
  assert.equal(anonymousResponse.status, 401);

  const invalidOrigin = await request('/api/auth/register', {
    method: 'POST',
    body: registration,
    origin: 'https://untrusted.example',
  });
  assert.equal(invalidOrigin.status, 403);

  const invalidRegistration = await request('/api/auth/register', {
    method: 'POST',
    body: { ...registration, password: 'short' },
  });
  assert.equal(invalidRegistration.status, 400);

  const registerResponse = await request('/api/auth/register', {
    method: 'POST',
    body: registration,
    origin: process.env.CLIENT_URL,
  });
  assert.equal(registerResponse.status, 201);
  const registered = await registerResponse.json();
  assert.equal(registered.user.role, 'student');
  assert.equal('passwordHash' in registered.user, false);
  const registeredCookie = readSessionCookie(registerResponse);

  const storedUser = database.prepare('SELECT password_hash AS passwordHash, role FROM users WHERE id = ?').get(registered.user.id);
  assert.match(storedUser.passwordHash, /^\$2[aby]\$/);
  assert.notEqual(storedUser.passwordHash, registration.password);
  assert.equal(storedUser.role, 'student');

  const currentUserResponse = await request('/api/auth/me', { cookie: registeredCookie });
  assert.equal(currentUserResponse.status, 200);
  assert.equal((await currentUserResponse.json()).user.email, registration.email);

  const duplicateEmailResponse = await request('/api/auth/register', {
    method: 'POST',
    body: { ...registration, email: registration.email.toUpperCase(), rollNumber: '24IT043' },
  });
  assert.equal(duplicateEmailResponse.status, 409);

  const duplicateRollResponse = await request('/api/auth/register', {
    method: 'POST',
    body: { ...registration, email: 'another@college.example' },
  });
  assert.equal(duplicateRollResponse.status, 409);

  const studentAdminResponse = await request('/api/admin/summary', { cookie: registeredCookie });
  assert.equal(studentAdminResponse.status, 403);

  const invalidLogin = await request('/api/auth/login', {
    method: 'POST',
    body: { email: registration.email, password: 'wrong-password-123' },
    origin: process.env.CLIENT_URL,
  });
  assert.equal(invalidLogin.status, 401);

  const loginResponse = await request('/api/auth/login', {
    method: 'POST',
    body: { email: registration.email.toUpperCase(), password: registration.password },
    origin: process.env.CLIENT_URL,
  });
  assert.equal(loginResponse.status, 200);
  const loginCookie = readSessionCookie(loginResponse);

  database.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(registered.user.id);
  const adminSummaryResponse = await request('/api/admin/summary', { cookie: loginCookie });
  assert.equal(adminSummaryResponse.status, 200);
  assert.equal((await adminSummaryResponse.json()).registeredUsers, 1);

  const logoutResponse = await request('/api/auth/logout', {
    method: 'POST',
    cookie: loginCookie,
    origin: process.env.CLIENT_URL,
  });
  assert.equal(logoutResponse.status, 200);
  assert.match(logoutResponse.headers.getSetCookie().join(';'), /Expires=Thu, 01 Jan 1970/i);

  const loggedOutResponse = await request('/api/auth/me', { cookie: loginCookie });
  assert.equal(loggedOutResponse.status, 401);
});

test('Google sign-in reports missing server configuration without creating a session', async () => {
  const previousClientId = process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_ID;

  try {
    const response = await request('/api/auth/google', {
      method: 'POST',
      body: { credential: 'unverified-token' },
      origin: process.env.CLIENT_URL,
    });
    assert.equal(response.status, 503);
    assert.match((await response.json()).error, /not configured/i);
    assert.equal(response.headers.getSetCookie().some((cookie) => cookie.startsWith('itc_session=')), false);
  } finally {
    if (previousClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
    else process.env.GOOGLE_CLIENT_ID = previousClientId;
  }
});

test('Google sign-in rejects malformed ID tokens without creating a session', async () => {
  const previousClientId = process.env.GOOGLE_CLIENT_ID;
  process.env.GOOGLE_CLIENT_ID = 'test-client-id.apps.googleusercontent.com';

  try {
    const response = await request('/api/auth/google', {
      method: 'POST',
      body: { credential: 'not-an-id-token' },
      origin: process.env.CLIENT_URL,
    });
    assert.equal(response.status, 401);
    assert.match((await response.json()).error, /could not verify/i);
    assert.equal(response.headers.getSetCookie().some((cookie) => cookie.startsWith('itc_session=')), false);
  } finally {
    if (previousClientId === undefined) delete process.env.GOOGLE_CLIENT_ID;
    else process.env.GOOGLE_CLIENT_ID = previousClientId;
  }
});
