import express from 'express';
import { Transaction } from '../models/Transaction.js';
import { Goal } from '../models/Goal.js';
import { ConsentLog } from '../models/ConsentLog.js';
import { CategoryRule } from '../models/CategoryRule.js';
import { Budget } from '../models/Budget.js';
import { Challenge } from '../models/Challenge.js';
import { Reminder } from '../models/Reminder.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();
router.use(requireAuth);

router.get('/status', async (req, res) => {
  try {
    const [txCount, goalCount, consentCount] = await Promise.all([
      Transaction.countDocuments({ userId: req.user.id }),
      Goal.countDocuments({ userId: req.user.id }),
      ConsentLog.countDocuments({ userId: req.user.id }),
    ]);
    res.json({
      transactionCount: txCount,
      goalCount,
      consentCount,
      dpdpCompliant: true,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * DELETE /api/privacy/all-data
 * One-click erasure under DPDP Act 2023.
 */
router.delete('/all-data', async (req, res) => {
  try {
    const [txRes, goalRes, consentRes, ruleRes, budgetRes, challengeRes, reminderRes] = await Promise.all([
      Transaction.deleteMany({ userId: req.user.id }),
      Goal.deleteMany({ userId: req.user.id }),
      ConsentLog.deleteMany({ userId: req.user.id }),
      CategoryRule.deleteMany({ userId: req.user.id }),
      Budget.deleteMany({ userId: req.user.id }),
      Challenge.deleteMany({ userId: req.user.id }),
      Reminder.deleteMany({ userId: req.user.id }),
    ]);

    res.json({
      deleted: true,
      removed: {
        transactions: txRes.deletedCount,
        goals: goalRes.deletedCount,
        consentLogs: consentRes.deletedCount,
        categoryRules: ruleRes.deletedCount,
        budgets: budgetRes.deletedCount,
        challenges: challengeRes.deletedCount,
        reminders: reminderRes.deletedCount,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
