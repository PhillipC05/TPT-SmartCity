const express = require('express');
const router = express.Router();
const { validate } = require('../../../shared/middleware');
const metersController = require('../controllers/metersController');

router.get('/', metersController.getMeters);
router.get('/readings', metersController.getLegacyReadings);
router.post('/', validate('body', metersController.createMeterSchema), metersController.createMeter);
router.post('/reading', validate('body', metersController.meterReadingSchema), metersController.recordMeterReading);
router.get('/:id', metersController.getMeterById);
router.put('/:id', validate('body', metersController.updateMeterSchema), metersController.updateMeter);
router.get('/:id/readings', metersController.getMeterReadings);

module.exports = router;