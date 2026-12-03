const express = require('express');
const auth = require('../middleware/auth');
const profileController = require('../controllers/profileController');

const router = express.Router();
router.get('/me', auth, profileController.getMe);
router.patch('/me', auth, profileController.updateMe);
router.get('/dashboard', auth, profileController.getDashboard);

module.exports = router;