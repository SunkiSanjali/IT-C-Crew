export function trustedOrigin(request, response, next) {
  const origin = request.get('origin');
  if (!origin) return next();

  const clientOrigin = process.env.CLIENT_URL || 'http://localhost:5173';
  if (origin !== clientOrigin) {
    return response.status(403).json({ error: 'Request origin is not allowed.' });
  }
  return next();
}
