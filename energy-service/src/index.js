const express = require('express');
const cors = require('cors');
const pino = require('pino');
const expressPino = require('express-pino-logger');
const { errorHandler, notFoundHandler, responseMiddleware, standardLimiter } = require('../shared/middleware');
const { createAuthMiddleware, authErrorHandler } = require('../shared/middleware/auth');
const { createHealthRoutes } = require('../shared/health');
const { createMetricsRegistry, metricsMiddleware, metricsEndpoint } = require('../shared/metrics');
const { initErrorTracking } = require('../shared/errorTracking');

const logger = pino({ level: process.env.LOG_LEVEL || 'info', name: 'energy-service' });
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
const metrics = createMetricsRegistry('energy_service');
app.use(metricsMiddleware(metrics));
app.get('/metrics', metricsEndpoint(metrics));

// Sentry Error Tracking
const errorTracker = initErrorTracking({
  serviceName: 'energy-service',
  version: '0.1.0'
});

// Health Check Endpoints (liveness, readiness, full health)
const health = createHealthRoutes({
  serviceName: 'Energy Monitoring Service',
  version: '0.1.0',
  hasDatabase: true
});
health.registerHealthRoutes(app);

// ============================================
// HEALTH & STATUS
// ============================================
const statusController = require('./controllers/statusController');
app.get('/api/energy/status', statusController.getStatus);

// ============================================
// ROUTES
// ============================================
app.use('/api/energy/zones', require('./routes/zones'));
app.use('/api/energy/meters', require('./routes/meters'));
app.use('/api/energy/consumption', require('./routes/readings'));
app.use('/api/energy/grid', require('./routes/grid'));
app.use('/api/energy/renewable', require('./routes/renewable'));
app.use('/api/energy/demand', require('./routes/demand'));
app.use('/api/energy/carbon', require('./routes/carbon'));
app.use('/api/energy/forecast', require('./routes/forecast'));
app.use('/api/energy/alerts', require('./routes/alerts'));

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
const PORT = process.env.PORT || 3002;

app.listen(PORT, () => {
  logger.info(`Energy Monitoring Service running on port ${PORT}`);
  logger.info(`API: http://localhost:${PORT}/api/energy/status`);
  logger.info(`Metrics: http://localhost:${PORT}/metrics`);
  logger.info(`Database: PostgreSQL (shared connection)`);
  logger.info(`Systems: Smart Meters, Grid Load, Renewables, Demand Response`);
});
