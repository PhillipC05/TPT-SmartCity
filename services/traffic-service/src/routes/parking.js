const express = require('express');
const router = express.Router();
const { validate } = require('../../../shared/middleware');
const parkingController = require('../controllers/parkingController');

// Legacy parking endpoint (must be before /:id routes)
router.get('/', parkingController.getParkingLegacy);

// Lots
router.get('/lots', parkingController.getParkingLots);
router.get('/lots/:id', parkingController.getParkingLotById);
router.post('/lots', validate('body', parkingController.createParkingLotSchema), parkingController.createParkingLot);

// Spaces
router.get('/spaces', parkingController.getParkingSpaces);
router.put('/spaces/:id/status', validate('body', parkingController.updateSpaceSchema), parkingController.updateParkingSpaceStatus);

module.exports = router;