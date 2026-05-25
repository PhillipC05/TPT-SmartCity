const express = require('express');
const cors = require('cors');
const pino = require('pino');
const expressPino = require('express-pino-logger');
const { errorHandler, notFoundHandler, responseMiddleware, standardLimiter } = require('../../shared/middleware');
const { createAuthMiddleware, authErrorHandler } = require('../../shared/middleware/auth');
const { createHealthRoutes } = require('../../shared/health');
const { createMetricsRegistry, metricsMiddleware, metricsEndpoint } = require('../../shared/metrics');
const { initErrorTracking } = require('../../shared/errorTracking');

const logger = pino({ level: process.env.LOG_LEVEL || 'info', name: 'traffic-service' });
const expressLogger = expressPino({ logger });

const app = express();
app.use(cors());
app.use(express.json());
app.use(expressLogger);
app.use(responseMiddleware);
app.use(standardLimiter);

// JWT Authentication (health/metrics/status endpoints are public)
app.use(createAuthMiddleware());

// Prometheus Metrics
const metrics = createMetricsRegistry('traffic_service');
app.use(metricsMiddleware(metrics));
app.get('/metrics', metricsEndpoint(metrics));

// Sentry Error Tracking
const errorTracker = initErrorTracking({
  serviceName: 'traffic-service',
  version: '0.1.0'
});

// Health Check Endpoints (liveness, readiness, full health)
const health = createHealthRoutes({
  serviceName: 'Traffic Management Service',
  version: '0.1.0',
  hasDatabase: true
});
health.registerHealthRoutes(app);

// ============================================
// HEALTH & STATUS
// ============================================
const statusController = require('./controllers/statusController');
app.get('/api/traffic/status', statusController.getStatus);

// ============================================
// ROUTES
// ============================================
app.use('/api/traffic/intersections', require('./routes/intersections'));
app.use('/api/traffic/lights', require('./routes/lights'));
app.use('/api/traffic/sensors', require('./routes/sensors'));
app.use('/api/traffic/incidents', require('./routes/incidents'));
app.use('/api/traffic/transit', require('./routes/transit'));
app.use('/api/traffic/parking', require('./routes/parking'));
app.use('/api/traffic', require('./routes/flow'));

// ============================================
// NOT FOUND & ERROR HANDLER
// ============================================
app.use(errorTracker.sentryErrorHandler);
app.use(authErrorHandler);
app.use(notFoundHandler);
app.use(errorHandler);

// ============================================
// SERVER STARTUP
// ============================================
const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
  logger.info(`Traffic Management Service running on port ${PORT}`);
  logger.info(`API: http://localhost:${PORT}/api/traffic/status`);
  logger.info(`Metrics: http://localhost:${PORT}/metrics`);
  logger.info(`Database: PostgreSQL (shared connection)`);
  logger.info(`Systems: Traffic Control, Transit, Parking`);
});