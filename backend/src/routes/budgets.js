import express from 'express';
import { Budget } from '../models/Budget.js';
import { Transaction } from '../models/Transaction.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();
router.use(requireAuth);

router.get('/', async (req, res) => {
  try {
    const [budgets, debits] = await Promise.all([
      Budget.find({ userId: req.user.id }).sort({ category: 1 }).lean(),
      Transaction.find({ userId: req.user.id, type: 'debit' }).lean(),
    ]);

    // Use latest month present in user's transactions (or current month)
    const monthKeys = debits.map((t) => {
      const d = new Date(t.date);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    });
    const activeMonthKey = monthKeys.length
      ? monthKeys.sort().pop()
      : `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;

    const spentByCategory = new Map();
    for (const tx of debits) {
      const d = new Date(tx.date);
      const mk = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (mk === activeMonthKey) {
        spentByCategory.set(tx.category, (spentByCategory.get(tx.category) || 0) + tx.amount);
      }
    }

    const enriched = budgets.map((b) => {
      const spent = Math.round(spentByCategory.get(b.category) || 0);
      const pct = b.monthlyLimit > 0 ? Math.round((spent / b.monthlyLimit) * 100) : 0;
      return {
        ...b,
        spent,
        percentage: pct,
        warning80: pct >= 80 && pct < 100,
        exceeded: pct >= 100,
        activeMonthKey,
      };
    });

    res.json({ budgets: enriched, activeMonthKey });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { category, monthlyLimit } = req.body;
    if (!category || !monthlyLimit || Number(monthlyLimit) <= 0) {
      return res.status(400).json({ error: 'Category and positive monthly limit are required.' });
    }
    const budget = await Budget.findOneAndUpdate(
      { userId: req.user.id, category },
      { userId: req.user.id, category, monthlyLimit: Number(monthlyLimit) },
      { upsert: true, new: true, runValidators: true }
    );
    res.status(201).json({ budget });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    await Budget.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
