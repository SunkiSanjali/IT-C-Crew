import jwt from 'jsonwebtoken';
import database from '../database/connection.js';
import { authCookieName, getJwtSecret, tokenAudience, tokenIssuer } from '../config/auth.js';

export function authenticate(request, response, next) {
  const token = request.cookies?.[authCookieName];
  if (!token) {
    return response.status(401).json({ error: 'Authentication required.' });
  }

  let claims;
  try {
    claims = jwt.verify(token, getJwtSecret(), {
      algorithms: ['HS256'],
      audience: tokenAudience,
      issuer: tokenIssuer,
    });
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      return response.status(401).json({ error: 'Your session is invalid or has expired. Please sign in again.' });
    }
    return next(error);
  }

  if (
    typeof claims === 'string'
    || typeof claims.sub !== 'string'
    || !/^[1-9]\d*$/.test(claims.sub)
    || typeof claims.jti !== 'string'
  ) {
    return response.status(401).json({ error: 'Your session is invalid. Please sign in again.' });
  }

  const user = database.prepare(`
    SELECT users.id, users.full_name AS fullName, users.email,
      users.roll_number AS rollNumber, users.role,
      users.approval_status AS approvalStatus
    FROM sessions
    JOIN users ON users.id = sessions.user_id
    WHERE sessions.id = ? AND sessions.user_id = ? AND sessions.expires_at > ?
      AND users.approval_status = 'approved'
  `).get(claims.jti, Number(claims.sub), Date.now());

  if (!user) {
    return response.status(401).json({ error: 'Your account is no longer available. Please sign in again.' });
  }

  request.user = user;
  request.sessionId = claims.jti;
  return next();
}

export function requireRole(role) {
  return (request, response, next) => {
    if (request.user?.role !== role) {
      return response.status(403).json({ error: 'You do not have permission to access this resource.' });
    }
    return next();
  };
}
