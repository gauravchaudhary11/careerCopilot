const express = require('express');
const auth = require('../middleware/auth');
const uploadResume = require('../middleware/uploadResume');
const analysisController = require('../controllers/analysisController');

const router = express.Router();
router.post('/resume', auth, analysisController.analyzeResume);
router.post('/resume-upload', auth, uploadResume.single('resume'), analysisController.analyzeUploadedResume);
router.post('/job-match', auth, analysisController.matchJob);
router.post('/job-match-upload', auth, uploadResume.single('resume'), analysisController.matchUploadedResume);

module.exports = router;