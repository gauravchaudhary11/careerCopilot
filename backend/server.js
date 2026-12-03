require('dotenv').config();

const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');

const authRoutes = require('./routes/authRoutes');
const profileRoutes = require('./routes/profileRoutes');
const analysisRoutes = require('./routes/analysisRoutes');
const careerRoutes = require('./routes/careerRoutes');
const roadmapRoutes = require('./routes/roadmapRoutes');

const app = express();

const clientOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',').map(origin => origin.trim()).filter(Boolean);
app.use(cors({ origin: (origin, callback) => {
  const localDevelopmentOrigin = process.env.NODE_ENV !== 'production'
    && /^https?:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin || '');
  callback(null, !origin || clientOrigins.includes(origin) || localDevelopmentOrigin);
} }));
app.use(express.json({ limit: '2mb' }));

app.get('/', (req, res) => res.send('Welcome to the AI Career Copilot API'));
app.get('/api/health', (req, res) => res.json({ status: 'ok', service: 'AI Career Copilot API' }));

app.use('/api/auth', authRoutes);
app.use('/api', profileRoutes);
app.use('/api/analysis', analysisRoutes);
app.use('/api', careerRoutes);
app.use('/api/roadmap', roadmapRoutes);

app.use((err, req, res, next) => {
  console.error(err);
  if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'Uploaded file must be 10 MB or smaller.' });
  if (err.code === 'LIMIT_UNEXPECTED_FILE') return res.status(400).json({ error: 'Upload one resume file at a time.' });
  if (err.code === 11000) return res.status(409).json({ error: 'This email is already registered.' });
  const status = err.status || 500;
  return res.status(status).json({
    error: status === 500 && process.env.NODE_ENV === 'production' ? 'Something went wrong.' : err.message
  });
});

const port = process.env.PORT || 5000;

async function start() {
  if (process.env.MONGODB_URI) {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB');
  } else {
    console.log('MONGODB_URI not set; configure MongoDB before using account and analysis endpoints');
  }

  app.listen(port, () => console.log(`Career Copilot API listening on http://localhost:${port}`));
}

start().catch(error => {
  console.error('Could not start API:', error.message);
  process.exit(1);
});
