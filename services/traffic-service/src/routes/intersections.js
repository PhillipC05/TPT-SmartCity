const express = require('express');
const router = express.Router();
const { validate } = require('../../../shared/middleware');
const intersectionsController = require('../controllers/intersectionsController');

// GET /api/traffic/intersections
router.get('/', intersectionsController.getIntersections);
// GET /api/traffic/intersections/:id
router.get('/:id', intersectionsController.getIntersectionById);
// PUT /api/traffic/intersections/:id/lights
router.put('/:id/lights', validate('body', intersectionsController.batchLightSchema), intersectionsController.batchUpdateLights);

module.exports = router;