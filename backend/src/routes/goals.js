import express from 'express';
import { Goal } from '../models/Goal.js';
import { requireAuth } from '../middleware/auth.js';
import { encryptText, decryptText } from '../services/cryptoService.js';

const router = express.Router();
router.use(requireAuth);

function decryptGoal(goal) {
  if (!goal) return goal;
  return { ...goal, title: decryptText(goal.title) };
}

router.get('/', async (req, res) => {
  try {
    const goals = await Goal.find({ userId: req.user.id }).sort({ createdAt: -1 }).lean();
    res.json({ goals: goals.map(decryptGoal) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const {
      title,
      targetAmount,
      currentAmount = 0,
      targetDate = null,
      category = 'Savings',
      persona,
    } = req.body;
    if (!title || !targetAmount || Number(targetAmount) <= 0) {
      return res.status(400).json({ error: 'Goal title and positive target amount are required.' });
    }
    const goal = await Goal.create({
      userId: req.user.id,
      title: encryptText(String(title).trim()),
      targetAmount: Number(targetAmount),
      currentAmount: Number(currentAmount) || 0,
      targetDate: targetDate ? new Date(targetDate) : null,
      category,
      persona: persona || req.user.mode || 'student',
    });
    res.status(201).json({ goal: decryptGoal(goal.toObject()) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/:id', async (req, res) => {
  try {
    const { addAmount, currentAmount, title, targetAmount } = req.body;
    const goal = await Goal.findOne({ _id: req.params.id, userId: req.user.id });
    if (!goal) return res.status(404).json({ error: 'Goal not found.' });

    if (addAmount !== undefined) {
      goal.currentAmount = Math.max(0, goal.currentAmount + Number(addAmount));
    }
    if (currentAmount !== undefined) {
      goal.currentAmount = Math.max(0, Number(currentAmount));
    }
    if (title) goal.title = encryptText(String(title).trim());
    if (targetAmount && Number(targetAmount) > 0) goal.targetAmount = Number(targetAmount);

    await goal.save();
    res.json({ goal: decryptGoal(goal.toObject()) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const deleted = await Goal.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
    if (!deleted) return res.status(404).json({ error: 'Goal not found.' });
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
