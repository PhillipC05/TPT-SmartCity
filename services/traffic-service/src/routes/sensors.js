const express = require('express');
const router = express.Router();
const { validate } = require('../../../shared/middleware');
const sensorsController = require('../controllers/sensorsController');

// GET /api/traffic/sensors
router.get('/', sensorsController.getSensors);
// POST /api/traffic/sensors
router.post('/', validate('body', sensorsController.createSensorSchema), sensorsController.createSensor);
// POST /api/traffic/sensor/reading
router.post('/reading', validate('body', sensorsController.sensorReadingSchema), sensorsController.recordSensorReading);
// GET /api/traffic/sensors/:id/readings
router.get('/:id/readings', sensorsController.getSensorReadings);

module.exports = router;