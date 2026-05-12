/**
 * Shared rate-limiting middleware.
 * Wraps express-rate-limit with sensible defaults for microservices.
 * Each service can import and customise.
 */

const rateLimit = require('express-rate-limit');

/**
 * Creates a rate limiter middleware with the given configuration.
 * @param {object} options - Override defaults.
 * @param {number} options.windowMs - Time window in ms (default 60 000 = 1 minute).
 * @param {number} options.max - Max requests per window (default 100).
 * @param {string} options.message - Custom error message.
 */
function createRateLimiter(options = {}) {
  return rateLimit({
    windowMs: options.windowMs || 60 * 1000,       // 1 minute
    max: options.max || 100,                         // 100 requests per minute
    standardHeaders: true,
    legacyHeaders: false,
    message: options.message || {
      success: false,
      error: 'Too many requests — please try again later'
    },
    ...options
  });
}

/**
 * Standard rate limiter for general API endpoints.
 */
const standardLimiter = createRateLimiter();

/**
 * Strict rate limiter for auth / POST endpoints.
 */
const strictLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 30,
  message: {
    success: false,
    error: 'Too many requests — rate limit exceeded'
  }
});

module.exports = { createRateLimiter, standardLimiter, strictLimiter };