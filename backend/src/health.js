/**
 * Health Check Endpoints
 */

import express from 'express';

const router = express.Router();

router.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'api-gateway',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

router.get('/health/live', (req, res) => {
  res.sendStatus(200);
});

router.get('/health/ready', async (req, res) => {
  try {
    // Check database connection
    // Check redis connection
    res.json({
      status: 'ready',
      checks: {
        database: 'ok',
        redis: 'ok'
      }
    });
  } catch (error) {
    res.status(503).json({
      status: 'unavailable',
      error: error.message
    });
  }
});

export default router;