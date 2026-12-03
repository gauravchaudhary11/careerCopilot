const jwt = require('jsonwebtoken');
module.exports = function auth(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'Sign in to continue.' });
  try { req.user = jwt.verify(token, process.env.JWT_SECRET || 'local-dev-secret-change-me'); next(); }
  catch { return res.status(401).json({ error: 'Your session has expired. Sign in again.' }); }
};
