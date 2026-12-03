const express = require('express');
const auth = require('../middleware/auth');
const roadmapController = require('../controllers/roadmapController');

const router = express.Router();
router.get('/', auth, roadmapController.getRoadmap);
router.post('/generate', auth, roadmapController.generateRoadmap);
router.patch('/items/:itemId', auth, roadmapController.updateRoadmapItem);

module.exports = router;