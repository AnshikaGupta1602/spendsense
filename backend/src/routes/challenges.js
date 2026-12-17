import express from 'express';
import { Challenge } from '../models/Challenge.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  try {
    const challenges = await Challenge.find({ userId: req.user.id }).sort({ createdAt: -1 }).lean();
    res.json({ challenges });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { title, targetDays = 7 } = req.body;
    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: 'Challenge title is required.' });
    }
    const challenge = await Challenge.create({
      userId: req.user.id,
      title: String(title).trim(),
      targetDays: Number(targetDays) || 7,
      completedDays: 0,
      status: 'active',
    });
    res.status(201).json({ challenge });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/:id', async (req, res) => {
  try {
    const { delta = 1 } = req.body;
    const challenge = await Challenge.findOne({ _id: req.params.id, userId: req.user.id });
    if (!challenge) return res.status(404).json({ error: 'Challenge not found.' });

    challenge.completedDays = Math.max(
      0,
      Math.min(challenge.targetDays, challenge.completedDays + Number(delta))
    );
    challenge.status = challenge.completedDays >= challenge.targetDays ? 'completed' : 'active';
    await challenge.save();
    res.json({ challenge });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    await Challenge.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
