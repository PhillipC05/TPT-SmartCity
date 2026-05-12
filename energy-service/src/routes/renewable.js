const express = require('express');
const router = express.Router();
const { validate } = require('../../../shared/middleware');
const renewableController = require('../controllers/renewableController');

router.get('/', renewableController.getRenewable);
router.post('/reading', validate('body', renewableController.renewableReadingSchema), renewableController.recordRenewableReading);

module.exports = router;