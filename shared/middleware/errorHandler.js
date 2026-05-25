/**
 * Centralized Express error handling middleware.
 * Catches all errors and returns a consistent JSON error response.
 */
function errorHandler(err, req, res, _next) {
  console.error(`[${new Date().toISOString()}] Error:`, err);

  // Handle known error types
  if (err.name === 'NotFoundError') {
    return res.status(404).json({
      success: false,
      error: err.message || 'Resource not found'
    });
  }

  if (err.name === 'ValidationError') {
    return res.status(400).json({
      success: false,
      error: err.message || 'Validation failed'
    });
  }

  if (err.name === 'UnauthorizedError' || err.status === 401) {
    return res.status(401).json({
      success: false,
      error: err.message || 'Unauthorized'
    });
  }

  if (err.status === 403) {
    return res.status(403).json({
      success: false,
      error: err.message || 'Forbidden'
    });
  }

  if (err.code === '23505') {
    return res.status(409).json({
      success: false,
      error: 'Resource already exists'
    });
  }

  if (err.code === '23503') {
    return res.status(400).json({
      success: false,
      error: 'Invalid reference — related resource not found'
    });
  }

  // Default — internal server error
  const statusCode = err.status || err.statusCode || 500;
  res.status(statusCode).json({
    success: false,
    error: statusCode === 500 ? 'Internal server error' : err.message
  });
  // Log full error details server-side only
  if (statusCode >= 500) {
    console.error(`[${new Date().toISOString()}] Internal error:`, err);
  }
}

/**
 * Wraps an async route handler so errors are forwarded to Express error middleware.
 * Eliminates the need for try/catch in every route.
 */
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * Creates a 404 handler for unknown routes.
 */
function notFoundHandler(req, res) {
  res.status(404).json({
    success: false,
    error: `Route not found: ${req.method} ${req.originalUrl}`
  });
}

module.exports = { errorHandler, asyncHandler, notFoundHandler };