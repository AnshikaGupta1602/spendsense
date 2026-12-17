import express from 'express';
import { User, USER_MODES } from '../models/User.js';
import { hashPassword, verifyPassword, signJwt } from '../services/cryptoService.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();

function sanitizeUser(user) {
  return {
    id: String(user._id),
    name: user.name || '',
    email: user.email,
    mode: user.mode || 'student',
    language: user.language || 'en',
    theme: user.theme || 'light',
    createdAt: user.createdAt,
  };
}

/**
 * POST /api/auth/signup
 */
router.post('/signup', async (req, res) => {
  try {
    const { name = '', email, password, mode = 'student' } = req.body;
    const normalizedEmail = String(email || '').trim().toLowerCase();

    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!password || String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    if (!USER_MODES.includes(mode)) {
      return res.status(400).json({ error: 'Invalid mode selected.' });
    }

    const existing = await User.findOne({ email: normalizedEmail }).lean();
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists.' });
    }

    const passwordHash = await hashPassword(String(password));
    const user = await User.create({
      name: String(name || '').trim(),
      email: normalizedEmail,
      passwordHash,
      mode,
    });

    const token = signJwt({
      sub: String(user._id),
      email: user.email,
      mode: user.mode,
    });

    res.status(201).json({ token, user: sanitizeUser(user) });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Signup failed.' });
  }
});

/**
 * POST /api/auth/login
 */
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const normalizedEmail = String(email || '').trim().toLowerCase();

    if (!normalizedEmail || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const valid = await verifyPassword(String(password), user.passwordHash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = signJwt({
      sub: String(user._id),
      email: user.email,
      mode: user.mode,
    });

    res.json({ token, user: sanitizeUser(user) });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Login failed.' });
  }
});

/**
 * GET /api/auth/me
 */
router.get('/me', requireAuth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).lean();
    if (!user) return res.status(404).json({ error: 'User not found.' });
    res.json({ user: sanitizeUser(user) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * PATCH /api/auth/me
 */
router.patch('/me', requireAuth, async (req, res) => {
  try {
    const { mode, name, language, theme } = req.body;
    const updates = {};
    if (mode !== undefined) {
      if (!USER_MODES.includes(mode)) {
        return res.status(400).json({ error: 'Invalid mode.' });
      }
      updates.mode = mode;
    }
    if (name !== undefined) updates.name = String(name).trim();
    if (language === 'en' || language === 'hi') updates.language = language;
    if (theme === 'light' || theme === 'dark') updates.theme = theme;

    const user = await User.findByIdAndUpdate(req.user.id, updates, { new: true }).lean();
    if (!user) return res.status(404).json({ error: 'User not found.' });

    const token = signJwt({
      sub: String(user._id),
      email: user.email,
      mode: user.mode,
    });

    res.json({ user: sanitizeUser(user), token });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
