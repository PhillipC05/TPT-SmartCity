/**
 * Standardized API response helper.
 * Ensures all endpoints return { success, data } format consistently.
 */

/**
 * Wraps a successful response.
 * @param {object} payload - The data to return.
 * @param {number} statusCode - HTTP status (default 200).
 */
function successResponse(payload, statusCode = 200) {
  return { success: true, data: payload };
}

/**
 * Wraps an error response.
 * @param {string} message - Description of the error.
 * @param {number} statusCode - HTTP status (default 500).
 */
function errorResponse(message, statusCode = 500) {
  return { success: false, error: message };
}

/**
 * Express middleware that attaches helpers to res for consistent response format.
 */
function responseMiddleware(req, res, next) {
  res.success = (data, statusCode = 200) => {
    return res.status(statusCode).json(successResponse(data, statusCode));
  };

  res.error = (message, statusCode = 500) => {
    return res.status(statusCode).json(errorResponse(message, statusCode));
  };

  res.created = (data) => {
    return res.status(201).json(successResponse(data, 201));
  };

  next();
}

module.exports = { successResponse, errorResponse, responseMiddleware };