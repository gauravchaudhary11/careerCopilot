const mongoose = require('mongoose');
const analysisSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, enum: ['resume', 'job-match'], required: true },
  fileName: String,
  targetRole: String,
  score: { type: Number, min: 0, max: 100 },
  strengths: [String],
  gaps: [String],
  suggestions: [String],
  createdAt: { type: Date, default: Date.now }
});
module.exports = mongoose.model('Analysis', analysisSchema);
