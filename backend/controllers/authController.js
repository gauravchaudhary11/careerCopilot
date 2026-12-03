const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const User = require('../models/User');
const { sendVerificationCode } = require('../services/emailService');

const OTP_LIFETIME_MS = 10 * 60 * 1000;
const OTP_RESEND_WAIT_MS = 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const OTP_FIELDS = '+emailOtpHash +emailOtpExpiresAt +emailOtpSentAt +emailOtpAttempts';

const tokenFor = user => jwt.sign(
  { id: user._id, name: user.name, email: user.email },
  process.env.JWT_SECRET || 'local-dev-secret-change-me',
  { expiresIn: '7d' }
);
const publicUser = user => ({ id: user.id, name: user.name, email: user.email });
const hashOtp = code => crypto.createHmac('sha256', process.env.JWT_SECRET || 'local-dev-secret-change-me').update(code).digest('hex');
const createOtp = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');

async function sendOtp(user) {
  const now = new Date();
  if (user.emailOtpSentAt && now - user.emailOtpSentAt < OTP_RESEND_WAIT_MS) {
    const error = new Error('Please wait a minute before requesting another code.');
    error.status = 429;
    throw error;
  }
  const code = createOtp();
  user.emailOtpHash = hashOtp(code);
  user.emailOtpExpiresAt = new Date(now.getTime() + OTP_LIFETIME_MS);
  user.emailOtpSentAt = now;
  user.emailOtpAttempts = 0;
  await user.save();
  await sendVerificationCode({ to: user.email, name: user.name, code });
}

exports.register = async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    if (!name || !/^\S+@\S+\.\S+$/.test(email) || password.length < 8) {
      return res.status(400).json({ error: 'Enter your name, a valid email and a password of at least 8 characters.' });
    }
    let user = await User.findOne({ email }).select(OTP_FIELDS);
    if (user?.emailVerified) return res.status(409).json({ error: 'An account with this email already exists.' });
    let created = false;
    if (!user) {
      user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 12), emailVerified: false });
      created = true;
    }
    try {
      await sendOtp(user);
    } catch (error) {
      if (created) await User.deleteOne({ _id: user._id });
      throw error;
    }
    return res.status(created ? 201 : 200).json({ verificationRequired: true, email: user.email, message: 'A six-digit verification code was sent to your email.' });
  } catch (error) { return next(error); }
};

exports.verifyEmail = async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const code = String(req.body.code || '').trim();
    if (!/^\d{6}$/.test(code)) return res.status(400).json({ error: 'Enter the six-digit code from your email.' });
    const user = await User.findOne({ email }).select(OTP_FIELDS);
    if (!user) return res.status(400).json({ error: 'That verification code is invalid or expired.' });
    if (user.emailVerified) return res.json({ message: 'Email is already verified.' });
    if (!user.emailOtpHash || !user.emailOtpExpiresAt || user.emailOtpExpiresAt <= new Date()) {
      return res.status(400).json({ error: 'That verification code has expired. Request a new code.' });
    }
    if (user.emailOtpAttempts >= MAX_OTP_ATTEMPTS) {
      return res.status(429).json({ error: 'Too many incorrect attempts. Request a new code and try again.' });
    }
    const submittedHash = hashOtp(code);
    const submitted = Buffer.from(submittedHash, 'hex');
    const stored = Buffer.from(user.emailOtpHash, 'hex');
    const valid = submitted.length === stored.length && crypto.timingSafeEqual(submitted, stored);
    if (!valid) {
      user.emailOtpAttempts += 1;
      await user.save();
      const remaining = Math.max(0, MAX_OTP_ATTEMPTS - user.emailOtpAttempts);
      return res.status(400).json({ error: remaining ? `That code is incorrect. ${remaining} attempts left.` : 'Too many incorrect attempts. Request a new code.' });
    }
    user.emailVerified = true;
    user.emailOtpHash = '';
    user.emailOtpExpiresAt = null;
    user.emailOtpSentAt = null;
    user.emailOtpAttempts = 0;
    await user.save();
    return res.json({ token: tokenFor(user), user: publicUser(user) });
  } catch (error) { return next(error); }
};

exports.resendVerification = async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const user = await User.findOne({ email }).select(OTP_FIELDS);
    if (!user || user.emailVerified) return res.json({ message: 'If that account needs verification, a new code will be sent.' });
    await sendOtp(user);
    return res.json({ message: 'A new verification code was sent to your email.' });
  } catch (error) { return next(error); }
};

exports.login = async (req, res, next) => {
  try {
    const user = await User.findOne({ email: String(req.body.email || '').trim().toLowerCase() });
    if (!user || !await bcrypt.compare(req.body.password || '', user.passwordHash)) {
      return res.status(401).json({ error: 'Email or password is incorrect.' });
    }
    if (!user.emailVerified) return res.status(403).json({ error: 'Verify your email with the code we sent before signing in.', verificationRequired: true });
    return res.json({ token: tokenFor(user), user: publicUser(user) });
  } catch (error) { return next(error); }
};
