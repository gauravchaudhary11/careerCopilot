const multer = require('multer');
const path = require('path');

const uploadResume = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter(req, file, callback) {
    const extension = path.extname(file.originalname || '').toLowerCase();
    if (!['.pdf', '.docx'].includes(extension)) {
      const error = new Error('Upload a PDF or DOCX resume.');
      error.status = 400;
      return callback(error);
    }
    return callback(null, true);
  }
});

module.exports = uploadResume;
