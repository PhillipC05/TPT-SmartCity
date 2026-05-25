/**
 * Shared JWT authentication middleware for microservices.
 * Supports both HS256 (symmetric) and RS256 (asymmetric) algorithms.
 * In production, RS256 is recommended for key isolation between services.
 */

const fs = require('fs');
const path = require('path');
const { expressjwt } = require('express-jwt');

const JWT_SECRET = process.env.JWT_SECRET || 'development-secret-key-change-in-production';
const JWT_ALGORITHM = process.env.JWT_ALGORITHM || 'RS256';

// Load public key for RS256 verification; fall back to shared secret for HS256
let jwtSecret;
if (JWT_ALGORITHM === 'RS256') {
  const publicKeyPath = process.env.JWT_PUBLIC_KEY_PATH || path.join(__dirname, '../../keys/public.pem');
  try {
    jwtSecret = fs.readFileSync(publicKeyPath, 'utf8');
  } catch (err) {
    console.warn(`RS256 public key not found at ${publicKeyPath}, falling back to HS256`);
    jwtSecret = JWT_SECRET;
  }
} else {
  jwtSecret = JWT_SECRET;
}

/**
 * Creates JWT authentication middleware for a service.
 * All routes except health/metrics/status require valid JWT.
 * @param {Object} options
 * @param {Array<string>} options.additionalPublicPaths - Extra public paths for this service
 * @returns {Function} Express middleware
 */
function createAuthMiddleware(options = {}) {
  const publicPaths = [
    '/health',
    '/health/live',
    '/health/ready',
    '/metrics',
    '/api/status',
    '/api/health',
    /^\/api\/.*\/status$/,
    ...(options.additionalPublicPaths || [])
  ];

  return expressjwt({
    secret: jwtSecret,
    algorithms: [JWT_ALGORITHM],
    credentialsRequired: true
  }).unless({ path: publicPaths });
}

/**
 * Express error handler for JWT authentication errors.
 * Catches UnauthorizedError from express-jwt and returns 401.
 */
function authErrorHandler(err, req, res, next) {
  if (err.name === 'UnauthorizedError') {
    return res.status(401).json({
      success: false,
      error: 'Unauthorized',
      message: 'Invalid or expired token'
    });
  }
  next(err);
}

/**
 * Role-based authorization middleware factory.
 * @param {Array<string>} allowedRoles - Roles that can access the route
 * @returns {Function} Express middleware
 */
function requireRole(allowedRoles) {
  return (req, res, next) => {
    if (!req.auth || !req.auth.role) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden',
        message: 'No role information available'
      });
    }
    if (!allowedRoles.includes(req.auth.role)) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden',
        message: 'Insufficient permissions. Required role(s): ' + allowedRoles.join(', ')
      });
    }
    next();
  };
}

module.exports = { createAuthMiddleware, authErrorHandler, requireRole };