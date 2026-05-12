const express = require('express');
const router = express.Router();
const { validate } = require('../../../shared/middleware');
const lightsController = require('../controllers/lightsController');

// GET /api/traffic/lights
router.get('/', lightsController.getLights);
// GET /api/traffic/lights/:id
router.get('/:id', lightsController.getLightById);
// PUT /api/traffic/lights/:id
router.put('/:id', validate('body', lightsController.updateLightSchema), lightsController.updateLight);

module.exports = router;