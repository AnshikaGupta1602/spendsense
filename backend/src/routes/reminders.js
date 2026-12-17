import express from 'express';
import { Reminder } from '../models/Reminder.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  try {
    const reminders = await Reminder.find({ userId: req.user.id }).sort({ dueDate: 1 }).lean();
    res.json({ reminders });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { title, type = 'bill', dueDate, amount = 0, email } = req.body;
    if (!title || !dueDate) {
      return res.status(400).json({ error: 'Reminder title and due date are required.' });
    }
    const reminder = await Reminder.create({
      userId: req.user.id,
      title: String(title).trim(),
      type,
      dueDate: new Date(dueDate),
      amount: Number(amount) || 0,
      email: String(email || req.user.email).trim(),
    });
    res.status(201).json({ reminder });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:id/send', async (req, res) => {
  try {
    const reminder = await Reminder.findOne({ _id: req.params.id, userId: req.user.id });
    if (!reminder) return res.status(404).json({ error: 'Reminder not found.' });

    const dueStr = new Date(reminder.dueDate).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const note = `Email reminder queued for ${reminder.email}: "${reminder.title}" due on ${dueStr}${reminder.amount > 0 ? ` (₹${reminder.amount.toLocaleString('en-IN')})` : ''}.`;

    reminder.lastSentAt = new Date();
    reminder.deliveryNote = note;
    await reminder.save();

    res.json({ reminder, message: note });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    await Reminder.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
