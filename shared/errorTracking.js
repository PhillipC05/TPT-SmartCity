/**
 * Structured Error Tracking Module - Shared across all services
 * Provides Sentry integration and structured error reporting.
 * Falls back gracefully if SENTRY_DSN is not configured.
 */

/**
 * Initialize error tracking for a service
 * @param {Object} options
 * @param {string} options.serviceName - Name of the service
 * @param {string} options.version - Service version
 * @param {string} options.environment - Environment (production, staging, development)
 * @returns {Object} { captureException, captureMessage, setUser, shutdown }
 */
function initErrorTracking(options) {
  const { serviceName = 'unknown', version = '0.1.0', environment = process.env.NODE_ENV || 'development' } = options;

  const sentryDsn = process.env.SENTRY_DSN;
  let Sentry = null;
  let enabled = false;

  if (sentryDsn) {
    try {
      Sentry = require('@sentry/node');
      Sentry.init({
        dsn: sentryDsn,
        environment,
        release: `${serviceName}@${version}`,
        tracesSampleRate: parseFloat(process.env.SENTRY_TRACES_SAMPLE_RATE || '0.1'),
        maxBreadcrumbs: 50,
        attachStacktrace: true,
        normalizeDepth: 6
      });

      // Set service name as tag for filtering
      Sentry.setTag('service', serviceName);
      enabled = true;

      console.log(`[${serviceName}] Sentry error tracking initialized (DSN: ${sentryDsn.substring(0, 20)}...)`);
    } catch (err) {
      console.warn(`[${serviceName}] Failed to initialize Sentry: ${err.message}. Continuing without error tracking.`);
    }
  } else {
    console.log(`[${serviceName}] No SENTRY_DSN configured — error tracking disabled`);
  }

  /**
   * Capture an exception with structured context
   * @param {Error} error - The error to capture
   * @param {Object} context - Additional context (e.g., { requestId, userId, extra: {} })
   */
  function captureException(error, context = {}) {
    if (enabled && Sentry) {
      Sentry.withScope((scope) => {
        if (context.requestId) {
          scope.setTag('request_id', context.requestId);
        }
        if (context.userId) {
          scope.setUser({ id: context.userId });
        }
        if (context.extra) {
          scope.setExtras(context.extra);
        }
        if (context.tags) {
          Object.entries(context.tags).forEach(([key, value]) => {
            scope.setTag(key, String(value));
          });
        }
        scope.setLevel(context.level || 'error');
        Sentry.captureException(error);
      });
    }

    // Always log structured error to console for local debugging
    const errorLog = {
      timestamp: new Date().toISOString(),
      service: serviceName,
      level: context.level || 'error',
      message: error.message,
      stack: error.stack?.split('\n').slice(0, 5).join('\n'),
      ...(context.requestId && { requestId: context.requestId }),
      ...(context.extra && { extra: context.extra })
    };
    console.error(`[ERROR_TRACKING]`, JSON.stringify(errorLog, null, 2));
  }

  /**
   * Capture a message/event for informational tracking
   * @param {string} message - The message
   * @param {Object} context - Additional context
   */
  function captureMessage(message, context = {}) {
    if (enabled && Sentry) {
      Sentry.withScope((scope) => {
        scope.setLevel(context.level || 'info');
        if (context.extra) {
          scope.setExtras(context.extra);
        }
        Sentry.captureMessage(message);
      });
    }
    console.log(`[${serviceName}] ${context.level || 'INFO'}: ${message}`);
  }

  /**
   * Set the current user for error tracking context
   * @param {Object} user - User object with at least an id property
   */
  function setUser(user) {
    if (enabled && Sentry) {
      Sentry.setUser(user);
    }
  }

  /**
   * Gracefully shutdown error tracking (flush pending events)
   */
  async function shutdown(timeoutMs = 2000) {
    if (enabled && Sentry) {
      try {
        await Sentry.close(timeoutMs);
        console.log(`[${serviceName}] Sentry flushed and closed`);
      } catch (err) {
        console.warn(`[${serviceName}] Sentry shutdown error: ${err.message}`);
      }
    }
  }

  /**
   * Express error handler middleware that captures errors with Sentry
   */
  function sentryErrorHandler(err, req, res, next) {
    const context = {
      requestId: req.headers['x-request-id'] || req.id,
      extra: {
        method: req.method,
        url: req.originalUrl || req.url,
        query: req.query,
        headers: {
          'content-type': req.headers['content-type'],
          'user-agent': req.headers['user-agent']
        }
      },
      tags: {
        route: req.route?.path || req.originalUrl
      }
    };

    if (req.user) {
      context.userId = req.user.id;
    }

    // Determine severity level
    const statusCode = err.status || err.statusCode || 500;
    context.level = statusCode >= 500 ? 'error' : 'warning';

    captureException(err, context);
    next(err); // Pass to the standard error handler
  }

  return {
    captureException,
    captureMessage,
    setUser,
    shutdown,
    sentryErrorHandler,
    enabled
  };
}

module.exports = { initErrorTracking };