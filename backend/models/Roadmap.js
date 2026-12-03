const mongoose = require('mongoose');

const roadmapItemSchema = new mongoose.Schema({
  skill: { type: String, required: true, trim: true },
  whyItMatters: { type: String, default: '' },
  estimatedHours: { type: Number, min: 1, max: 100, default: 3 },
  steps: { type: [String], default: [] },
  status: { type: String, enum: ['not-started', 'in-progress', 'completed'], default: 'not-started' }
});

const roadmapSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  targetRole: { type: String, required: true, trim: true },
  source: { type: String, enum: ['job-match', 'role-plan'], default: 'role-plan' },
  sourceAnalysis: { type: mongoose.Schema.Types.ObjectId, ref: 'Analysis', default: null },
  summary: { type: String, default: '' },
  items: { type: [roadmapItemSchema], default: [] }
}, { timestamps: true });

module.exports = mongoose.model('Roadmap', roadmapSchema);
