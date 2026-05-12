const express = require('express');
const cors = require('cors');
const pino = require('pino');
const expressPino = require('express-pino-logger');
const { errorHandler, notFoundHandler, responseMiddleware, standardLimiter } = require('../shared/middleware');

const logger = pino({ level: process.env.LOG_LEVEL || 'info', name: 'energy-service' });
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
app.use(notFoundHandler);
app.use(errorHandler);

// ============================================
// SERVER STARTUP
// ============================================
const PORT = process.env.PORT || 3002;

app.listen(PORT, () => {
  logger.info(`Energy Monitoring Service running on port ${PORT}`);
  logger.info(`API: http://localhost:${PORT}/api/energy/status`);
  logger.info(`Database: PostgreSQL (shared connection)`);
  logger.info(`Systems: Smart Meters, Grid Load, Renewables, Demand Response`);
});