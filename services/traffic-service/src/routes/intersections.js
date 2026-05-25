const express = require('express');
const router = express.Router();
const { validate, Joi } = require('../../../shared/middleware');
const intersectionsController = require('../controllers/intersectionsController');

const batchLightSchema = Joi.object({
  pattern: Joi.string().valid('all_red', 'emergency', 'pedestrian').required(),
  duration: Joi.number().integer().min(1).max(600).optional()
});

// GET /api/traffic/intersections
router.get('/', intersectionsController.getIntersections);
// GET /api/traffic/intersections/:id
router.get('/:id', intersectionsController.getIntersectionById);
// PUT /api/traffic/intersections/:id/lights
router.put('/:id/lights', validate('body', batchLightSchema), intersectionsController.batchUpdateLights);

module.exports = router;