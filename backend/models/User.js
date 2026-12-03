const mongoose = require('mongoose');
const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  emailVerified: { type: Boolean, default: true },
  emailOtpHash: { type: String, default: '', select: false },
  emailOtpExpiresAt: { type: Date, default: null, select: false },
  emailOtpSentAt: { type: Date, default: null, select: false },
  emailOtpAttempts: { type: Number, default: 0, select: false },
  targetRole: { type: String, default: '' },
  skills: { type: [String], default: [] }
}, { timestamps: true });
module.exports = mongoose.model('User', userSchema);
