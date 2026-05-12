const express = require('express');
const router = express.Router();
const { validate } = require('../../../shared/middleware');
const incidentsController = require('../controllers/incidentsController');

// GET /api/traffic/incidents
router.get('/', incidentsController.getIncidents);
// GET /api/traffic/incidents/:id
router.get('/:id', incidentsController.getIncidentById);
// POST /api/traffic/incidents
router.post('/', validate('body', incidentsController.createIncidentSchema), incidentsController.createIncident);
// PUT /api/traffic/incidents/:id
router.put('/:id', validate('body', incidentsController.updateIncidentSchema), incidentsController.updateIncident);

module.exports = router;