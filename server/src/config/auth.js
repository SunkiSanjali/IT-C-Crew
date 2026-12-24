export const authCookieName = 'itc_session';
export const tokenIssuer = 'it-c-connect';
export const tokenAudience = 'it-c-connect';
export const tokenLifetimeSeconds = 60 * 60 * 8;
export const requireRegistrationApproval = process.env.REQUIRE_REGISTRATION_APPROVAL?.toLowerCase() === 'true';

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('JWT_SECRET must be set to at least 32 characters before starting the API.');
  }
  return secret;
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api',
    maxAge: tokenLifetimeSeconds * 1000,
  };
}
