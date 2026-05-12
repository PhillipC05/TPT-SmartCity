const express = require('express');
const router = express.Router();
const readingsController = require('../controllers/readingsController');

router.get('/', readingsController.getConsumption);

module.exports = router;