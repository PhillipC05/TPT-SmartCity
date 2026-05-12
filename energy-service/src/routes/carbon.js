const express = require('express');
const router = express.Router();
const carbonController = require('../controllers/carbonController');

router.get('/', carbonController.getCarbon);

module.exports = router;