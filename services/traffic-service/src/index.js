const express = require('express');
const cors = require('cors');
const pino = require('pino');
const expressPino = require('express-pino-logger');
const { errorHandler, notFoundHandler, responseMiddleware, standardLimiter } = require('../../shared/middleware');

const logger = pino({ level: process.env.LOG_LEVEL || 'info', name: 'traffic-service' });
const expressLogger = expressPino({ logger });

const app = express();
app.use(cors());
app.use(express.json());
app.use(expressLogger);
app.use(responseMiddleware);
app.use(standardLimiter);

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
app.use(notFoundHandler);
app.use(errorHandler);

// ============================================
// SERVER STARTUP
// ============================================
const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
  logger.info(`Traffic Management Service running on port ${PORT}`);
  logger.info(`API: http://localhost:${PORT}/api/traffic/status`);
  logger.info(`Database: PostgreSQL (shared connection)`);
  logger.info(`Systems: Traffic Control, Transit, Parking`);
});