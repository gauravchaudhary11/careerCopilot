const nodemailer = require('nodemailer');

let cachedTransporter;

function getTransporter() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS) {
    const error = new Error('Email delivery is not configured. Add SMTP_HOST, SMTP_PORT, SMTP_USER and SMTP_PASS to the project root .env, then restart the backend.');
    error.status = 503;
    throw error;
  }
  if (!cachedTransporter) {
    const port = Number(SMTP_PORT);
    cachedTransporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port,
      secure: port === 465,
      auth: { user: SMTP_USER, pass: SMTP_PASS },
    });
  }
  return cachedTransporter;
}

async function sendVerificationCode({ to, name, code }) {
  const transporter = getTransporter();
  const from = process.env.SMTP_FROM || process.env.SMTP_USER;
  await transporter.sendMail({
    from: `Career Copilot <${from}>`,
    to,
    subject: 'Verify your Career Copilot email',
    text: `Hi ${name},\n\nYour Career Copilot verification code is ${code}. It expires in 10 minutes.\n\nIf you did not create this account, you can ignore this email.`,
  });
}

module.exports = { sendVerificationCode };
