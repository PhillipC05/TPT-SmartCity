const express = require('express');
const router = express.Router();
const { validate } = require('../../../shared/middleware');
const forecastController = require('../controllers/forecastController');

router.get('/', forecastController.getForecast);
router.post('/', validate('body', forecastController.createForecastSchema), forecastController.createForecast);

module.exports = router;