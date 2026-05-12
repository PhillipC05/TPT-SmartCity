const express = require('express');
const router = express.Router();
const { validate } = require('../../../shared/middleware');
const alertsController = require('../controllers/alertsController');

router.get('/', alertsController.getAlerts);
router.put('/:id', validate('body', alertsController.updateAlertSchema), alertsController.updateAlert);

module.exports = router;