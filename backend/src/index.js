import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import mongoose from 'mongoose';

import authRouter from './routes/auth.js';
import transactionsRouter from './routes/transactions.js';
import analyticsRouter from './routes/analytics.js';
import goalsRouter from './routes/goals.js';
import privacyRouter from './routes/privacy.js';
import budgetsRouter from './routes/budgets.js';
import challengesRouter from './routes/challenges.js';
import remindersRouter from './routes/reminders.js';

const app = express();
const PORT = process.env.PORT || 5001;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/spendsense';

const allowedOrigins = (process.env.FRONTEND_URL || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins.length ? allowedOrigins : true,
    credentials: true,
  })
);
app.use(express.json({ limit: '2mb' }));

let connectPromise = null;
async function connectDB() {
  if (mongoose.connection.readyState === 1) return;
  if (!connectPromise) {
    connectPromise = mongoose.connect(MONGODB_URI).catch((err) => {
      connectPromise = null;
      console.error('MongoDB connection error:', err.message);
    });
  }
  await connectPromise;
}

app.use(async (_req, _res, next) => {
  await connectDB();
  next();
});

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    service: 'SpendSense API',
    dbConnected: mongoose.connection.readyState === 1,
  });
});

app.use('/api/auth', authRouter);
app.use('/api/transactions', transactionsRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/goals', goalsRouter);
app.use('/api/privacy', privacyRouter);
app.use('/api/budgets', budgetsRouter);
app.use('/api/challenges', challengesRouter);
app.use('/api/reminders', remindersRouter);

async function start() {
  await connectDB();
  app.listen(PORT, () => {
    console.log(`SpendSense backend listening on http://localhost:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  start();
}

export default app;
