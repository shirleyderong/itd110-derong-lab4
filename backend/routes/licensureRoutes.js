const express = require('express');
const router = express.Router();
const {
    importDataset,
    getRegions,
    getByRegion,
    getOne,
    createOne,
    updateOne,
    deleteOne,
} = require('../controllers/licensureController');

router.post('/import', importDataset);
router.get('/regions', getRegions);
router.post('/', createOne);
router.get('/:region', getByRegion);
router.get('/:region/:year', getOne);
router.put('/:region/:year', updateOne);
router.delete('/:region/:year', deleteOne);

module.exports = router;
