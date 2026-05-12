const express = require('express');
const router = express.Router();
const gridController = require('../controllers/gridController');

router.get('/load', gridController.getGridLoad);

module.exports = router;