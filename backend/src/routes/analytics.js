import express from 'express';
import { Transaction } from '../models/Transaction.js';
import { Budget } from '../models/Budget.js';
import { Goal } from '../models/Goal.js';
import {
  generatePersonalizedTips,
  answerMoneyQuestion,
} from '../services/llmService.js';
import {
  buildSummary,
  detectSmartInsights,
  computeFinancialHealth,
  computeModeInsights,
} from '../services/analyticsService.js';
import { decryptText } from '../services/cryptoService.js';
import { requireAuth } from '../middleware/auth.js';

const router = express.Router();
router.use(requireAuth);

router.get('/summary', async (req, res) => {
  try {
    const mode = req.query.mode || req.user.mode || 'student';
    const [txs, budgets, goals] = await Promise.all([
      Transaction.find({ userId: req.user.id }).sort({ date: 1 }).lean(),
      Budget.find({ userId: req.user.id }).lean(),
      Goal.find({ userId: req.user.id }).lean(),
    ]);

    const summary = buildSummary(txs);
    const smartInsights = detectSmartInsights(txs, budgets);
    const financialHealth = computeFinancialHealth(summary, txs, goals);
    const modeInsights = computeModeInsights(txs, mode);

    res.json({
      ...summary,
      smartInsights,
      financialHealth,
      modeInsights,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/tips', async (req, res) => {
  try {
    const persona = req.query.persona || req.user.mode || 'student';
    const txs = await Transaction.find({ userId: req.user.id }).sort({ date: 1 }).lean();
    const summary = buildSummary(txs);
    const result = await generatePersonalizedTips(summary, persona);
    res.json({
      ...result,
      disclaimer: 'General information, not financial or tax advice.',
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/chat', async (req, res) => {
  try {
    const { question } = req.body;
    const [txs, budgets] = await Promise.all([
      Transaction.find({ userId: req.user.id }).sort({ date: 1 }).lean(),
      Budget.find({ userId: req.user.id }).lean(),
    ]);
    const decryptedTxs = txs.map((t) => ({
      ...t,
      description: decryptText(t.description),
    }));
    const summary = buildSummary(txs);
    const smartInsights = detectSmartInsights(txs, budgets);
    const result = await answerMoneyQuestion(question, summary, decryptedTxs, smartInsights);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
