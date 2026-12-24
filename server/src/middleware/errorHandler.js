export function notFound(request, _response, next) {
  const error = new Error(`Route not found: ${request.method} ${request.originalUrl}`);
  error.status = 404;
  next(error);
}

export function errorHandler(error, _request, response, next) {
  if (response.headersSent) return next(error);
  const status = Number.isInteger(error.status)
    ? error.status
    : error.code === 'LIMIT_FILE_SIZE'
      ? 413
      : error.name === 'MulterError'
        ? 400
        : 500;
  if (status >= 500) console.error(error);
  response.status(status).json({
    error: status >= 500
      ? 'Internal server error'
      : status === 413
        ? 'File exceeds the 20 MB upload limit.'
        : error.message,
  });
}
