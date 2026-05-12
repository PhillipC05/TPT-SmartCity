const express = require('express');
const router = express.Router();
const { validate } = require('../../../shared/middleware');
const transitController = require('../controllers/transitController');

// Legacy transit endpoint (must be before /:id routes)
router.get('/', transitController.getTransitLegacy);

// Routes
router.get('/routes', transitController.getTransitRoutes);
router.get('/routes/:id', transitController.getTransitRouteById);
router.post('/routes', validate('body', transitController.createRouteSchema), transitController.createTransitRoute);

// Stops
router.get('/stops', transitController.getTransitStops);
router.post('/stops', validate('body', transitController.createStopSchema), transitController.createTransitStop);

// Vehicles
router.get('/vehicles', transitController.getTransitVehicles);
router.get('/vehicles/:id', transitController.getTransitVehicleById);
router.put('/vehicles/:id/location', validate('body', transitController.vehicleLocationSchema), transitController.updateVehicleLocation);

module.exports = router;