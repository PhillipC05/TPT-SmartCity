/**
 * Health Check Middleware - Shared across all services
 * Provides consistent /health, /health/live, and /health/ready endpoints
 * for Kubernetes liveness/readiness probes and service monitoring.
 */
const { query } = require('./db');

/**
 * Creates health check middleware for a given service
 * @param {Object} options
 * @param {string} options.serviceName - Name of the service
 * @param {string} options.version - Service version string
 * @param {string} options.port - Service port
 * @param {boolean} options.hasDatabase - Whether service uses the database
 * @returns {Object} { healthRouter, registerHealthRoutes }
 */
function createHealthRoutes(options) {
  const { serviceName, version = '0.1.0', hasDatabase = true } = options;

  /**
   * GET /health - Full health check with status and uptime
   */
  function getHealth(req, res) {
    const healthData = {
      status: 'ok',
      service: serviceName,
      version,
      timestamp: new Date().toISOString(),
      uptime: process.uptime()
    };

    if (res.success) {
      res.success(healthData);
    } else {
      res.json({ success: true, data: healthData });
    }
  }

  /**
   * GET /health/live - Simple liveness probe (just checks process is alive)
   */
  function getLiveness(req, res) {
    res.sendStatus(200);
  }

  /**
   * GET /health/ready - Readiness probe (checks database connectivity)
   */
  async function getReadiness(req, res) {
    const checks = {};

    if (hasDatabase) {
      try {
        const dbResult = await query('SELECT 1 as ok');
        checks.database = dbResult.rows[0]?.ok === 1 ? 'ok' : 'error';
      } catch (err) {
        checks.database = 'error';
        checks.databaseError = err.message;
      }
    }

    const allHealthy = Object.values(checks).every(status => status === 'ok');

    if (allHealthy) {
      const response = {
        status: 'ready',
        checks
      };
      if (res.success) {
        res.success(response);
      } else {
        res.json({ success: true, data: response });
      }
    } else {
      if (res.error) {
        res.error({ status: 'unavailable', checks }, 503);
      } else {
        res.status(503).json({
          success: false,
          data: { status: 'unavailable', checks }
        });
      }
    }
  }

  /**
   * Express router with health endpoints
   */
  function registerHealthRoutes(app) {
    app.get('/health', getHealth);
    app.get('/health/live', getLiveness);
    app.get('/health/ready', getReadiness);
  }

  return { getHealth, getLiveness, getReadiness, registerHealthRoutes };
}

module.exports = { createHealthRoutes };