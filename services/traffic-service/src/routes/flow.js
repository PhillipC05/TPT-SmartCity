const express = require('express');
const router = express.Router();
const { validate } = require('../../../shared/middleware');
const flowController = require('../controllers/flowController');

// GET /api/traffic/flow
router.get('/flow', flowController.getFlow);
// POST /api/traffic/route
router.post('/route', validate('body', flowController.routePlanSchema), flowController.planRoute);

module.exports = router;