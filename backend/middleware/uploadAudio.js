const multer = require('multer');

const uploadAudio = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter(req, file, callback) {
    if (!file.mimetype || !file.mimetype.toLowerCase().startsWith('audio/')) {
      const error = new Error('The microphone recording could not be read as an audio file.');
      error.status = 400;
      return callback(error);
    }
    return callback(null, true);
  }
});

module.exports = uploadAudio;
