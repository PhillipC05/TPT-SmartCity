const express = require('express');
const router = express.Router();
const { validate } = require('../../../shared/middleware');
const demandController = require('../controllers/demandController');

router.get('/', demandController.getDemandEvents);
router.get('/:id', demandController.getDemandEventById);
router.post('/', validate('body', demandController.createDemandSchema), demandController.createDemandEvent);
router.put('/:id', validate('body', demandController.updateDemandSchema), demandController.updateDemandEvent);

module.exports = router;