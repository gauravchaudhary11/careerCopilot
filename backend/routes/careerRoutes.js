const express = require('express');
const auth = require('../middleware/auth');
const uploadAudio = require('../middleware/uploadAudio');
const careerController = require('../controllers/careerController');

const router = express.Router();
router.post('/chat', auth, careerController.chat);
router.post('/interview/feedback', auth, careerController.interviewFeedback);
router.post('/interview/start', auth, careerController.startInterview);
router.post('/interview/transcribe', auth, uploadAudio.single('audio'), careerController.transcribeInterviewAudio);
router.post('/interview/turn', auth, careerController.interviewTurn);

module.exports = router;