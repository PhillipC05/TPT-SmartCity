/**
 * Prometheus Metrics Module - Shared across all services
 * Provides consistent /metrics endpoint for Prometheus scraping.
 * Tracks standard HTTP request metrics, database metrics, and custom service metrics.
 */
const promClient = require('prom-client');

// Create a Registry for each service instance
function createMetricsRegistry(serviceName) {
  const register = new promClient.Registry();
  promClient.collectDefaultMetrics({ register, prefix: `${serviceName}_` });

  // --- Standard HTTP Metrics ---

  const httpRequestDuration = new promClient.Histogram({
    name: `${serviceName}_http_request_duration_seconds`,
    help: 'Duration of HTTP requests in seconds',
    labelNames: ['method', 'route', 'status_code'],
    buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5, 10],
    registers: [register]
  });

  const httpRequestTotal = new promClient.Counter({
    name: `${serviceName}_http_requests_total`,
    help: 'Total number of HTTP requests',
    labelNames: ['method', 'route', 'status_code'],
    registers: [register]
  });

  const httpRequestInFlight = new promClient.Gauge({
    name: `${serviceName}_http_requests_in_flight`,
    help: 'Current number of in-flight HTTP requests',
    registers: [register]
  });

  // --- Database Metrics ---

  const dbQueryDuration = new promClient.Histogram({
    name: `${serviceName}_db_query_duration_seconds`,
    help: 'Duration of database queries in seconds',
    labelNames: ['query_name'],
    buckets: [0.001, 0.01, 0.05, 0.1, 0.5, 1, 2],
    registers: [register]
  });

  const dbQueryTotal = new promClient.Counter({
    name: `${serviceName}_db_queries_total`,
    help: 'Total number of database queries',
    labelNames: ['query_name', 'status'],
    registers: [register]
  });

  const dbPoolSize = new promClient.Gauge({
    name: `${serviceName}_db_pool_size`,
    help: 'Current database connection pool size',
    registers: [register]
  });

  // --- Custom Service Metrics ---

  const serviceHealthStatus = new promClient.Gauge({
    name: `${serviceName}_health_status`,
    help: 'Service health status (1 = healthy, 0 = unhealthy)',
    registers: [register]
  });

  const serviceUptime = new promClient.Gauge({
    name: `${serviceName}_uptime_seconds`,
    help: 'Service uptime in seconds',
    registers: [register]
  });

  // Error counter by type
  const errorTotal = new promClient.Counter({
    name: `${serviceName}_errors_total`,
    help: 'Total number of errors by type',
    labelNames: ['error_type'],
    registers: [register]
  });

  // Active connections gauge
  const activeConnections = new promClient.Gauge({
    name: `${serviceName}_active_connections`,
    help: 'Number of active connections',
    labelNames: ['type'],
    registers: [register]
  });

  return {
    register,
    httpRequestDuration,
    httpRequestTotal,
    httpRequestInFlight,
    dbQueryDuration,
    dbQueryTotal,
    dbPoolSize,
    serviceHealthStatus,
    serviceUptime,
    errorTotal,
    activeConnections
  };
}

/**
 * Express middleware to track HTTP request metrics
 */
function metricsMiddleware(metrics) {
  return (req, res, next) => {
    metrics.httpRequestInFlight.inc();
    const start = process.hrtime.bigint();

    // Capture original end to wrap it
    const originalEnd = res.end;
    res.end = function (...args) {
      const durationNs = Number(process.hrtime.bigint() - start);
      const durationSec = durationNs / 1e9;

      const route = req.route ? req.route.path : req.originalUrl || req.url;
      const statusCode = res.statusCode;

      metrics.httpRequestDuration.observe({ method: req.method, route, status_code: statusCode }, durationSec);
      metrics.httpRequestTotal.inc({ method: req.method, route, status_code: statusCode });
      metrics.httpRequestInFlight.dec();

      originalEnd.apply(res, args);
    };

    next();
  };
}

/**
 * Creates the /metrics GET endpoint handler
 */
function metricsEndpoint(metrics) {
  return async (req, res) => {
    // Update dynamic metrics before responding
    metrics.serviceUptime.set(process.uptime());
    metrics.serviceHealthStatus.set(1);

    res.set('Content-Type', promClient.register.contentType);
    res.end(await metrics.register.metrics());
  };
}

module.exports = { createMetricsRegistry, metricsMiddleware, metricsEndpoint };