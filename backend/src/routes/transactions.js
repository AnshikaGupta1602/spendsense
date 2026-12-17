import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import { Transaction } from '../models/Transaction.js';
import { ConsentLog } from '../models/ConsentLog.js';
import { CategoryRule } from '../models/CategoryRule.js';
import {
  CATEGORIES,
  extractRulePattern,
  previewCsv,
  parseTransactionsWithMapping,
} from '../services/csvParser.js';
import { classifyUnclearTransactions } from '../services/llmService.js';
import { requireAuth } from '../middleware/auth.js';
import { encryptText, decryptText } from '../services/cryptoService.js';

const router = express.Router();
router.use(requireAuth);

function decryptTx(tx) {
  if (!tx) return tx;
  return {
    ...tx,
    description: decryptText(tx.description),
    aiReason: decryptText(tx.aiReason),
  };
}
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

/**
 * POST /api/transactions/preview
 * Parses CSV in memory, strips PII columns, detects format (HDFC, SBI, Standard, or Unknown),
 * and returns sample rows + suggested column mapping.
 */
router.post('/preview', upload.single('file'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'Please attach a CSV file.' });
    }
    const csvText = req.file.buffer.toString('utf-8');
    const preview = previewCsv(csvText);
    res.json(preview);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to parse CSV file.' });
  }
});

/**
 * POST /api/transactions/upload
 * Requires DPDP Act consentAccepted === true.
 * Parses CSV with detected or custom mapping, strips PII, saves to MongoDB.
 */
router.post('/upload', upload.single('file'), async (req, res) => {
  try {
    const consentAccepted = req.body.consentAccepted === 'true' || req.body.consentAccepted === true;
    if (!consentAccepted) {
      return res.status(400).json({
        error: 'DPDP Act consent is required before uploading or processing your statement.',
      });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'Please attach a CSV file.' });
    }

    let mapping;
    try {
      mapping = typeof req.body.mapping === 'string'
        ? JSON.parse(req.body.mapping)
        : req.body.mapping;
    } catch {
      return res.status(400).json({ error: 'Invalid column mapping format.' });
    }

    if (!mapping?.date || (!mapping?.amount && !mapping?.debitAmount && !mapping?.creditAmount)) {
      return res.status(400).json({
        error: 'Column mapping must include at least Date and Amount (or Debit/Credit columns).',
      });
    }

    const bankFormat = req.body.bankFormat || 'custom';
    const learnedRules = await CategoryRule.find({ userId: req.user.id }).lean();
    const csvText = req.file.buffer.toString('utf-8');
    const { transactions, skippedRows, accountLast4 } = parseTransactionsWithMapping(
      csvText,
      mapping,
      bankFormat,
      learnedRules
    );

    if (!transactions.length) {
      return res.status(400).json({
        error: 'No valid transactions could be parsed with the selected column mapping.',
      });
    }

    const uploadBatchId = crypto.randomUUID();
    const docs = transactions.map((t) => ({
      ...t,
      userId: req.user.id,
      description: encryptText(t.description),
      aiReason: encryptText(t.aiReason),
      uploadBatchId,
    }));
    const inserted = await Transaction.insertMany(docs);

    await ConsentLog.create({
      userId: req.user.id,
      dpdpVersion: 'DPDP-Act-2023-v1',
      bankFormat,
      accountLast4,
      rowCount: inserted.length,
    });

    const unclearCount = inserted.filter((t) => t.isUnclear).length;

    res.status(201).json({
      insertedCount: inserted.length,
      skippedRows,
      unclearCount,
      accountLast4,
      uploadBatchId,
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Upload failed.' });
  }
});

/**
 * GET /api/transactions
 */
router.get('/', async (req, res) => {
  try {
    const { type, category, unclear, limit = 200 } = req.query;
    const filter = { userId: req.user.id };
    if (type === 'debit' || type === 'credit') filter.type = type;
    if (category && category !== 'all') filter.category = category;
    if (unclear === 'true') filter.isUnclear = true;

    const transactions = await Transaction.find(filter)
      .sort({ date: -1, createdAt: -1 })
      .limit(Math.min(Number(limit) || 200, 1000))
      .lean();

    res.json({ transactions: transactions.map(decryptTx) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/transactions/resolve-unclear
 * Uses LLM API (with fallback) to classify unclear transactions.
 */
router.post('/resolve-unclear', async (req, res) => {
  try {
    const unclearTxs = (
      await Transaction.find({ userId: req.user.id, isUnclear: true }).limit(25).lean()
    ).map(decryptTx);
    if (!unclearTxs.length) {
      return res.json({ resolvedCount: 0, provider: 'none' });
    }

    const { results, provider } = await classifyUnclearTransactions(unclearTxs);

    const bulkOps = results.map((r) => ({
      updateOne: {
        filter: { _id: r.id, userId: req.user.id },
        update: {
          $set: {
            category: r.category,
            categorizedBy: 'llm',
            isUnclear: false,
            aiReason: encryptText(r.reason),
          },
        },
      },
    }));

    if (bulkOps.length) {
      await Transaction.bulkWrite(bulkOps);
    }

    res.json({
      resolvedCount: bulkOps.length,
      provider,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/transactions/rules
 * List user-remembered category corrections.
 */
router.get('/rules', async (req, res) => {
  try {
    const rules = await CategoryRule.find({ userId: req.user.id })
      .sort({ updatedAt: -1 })
      .lean();
    res.json({
      rules: rules.map((r) => ({
        ...r,
        sourceDescription: decryptText(r.sourceDescription),
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * DELETE /api/transactions/rules/:id
 */
router.delete('/rules/:id', async (req, res) => {
  try {
    await CategoryRule.findOneAndDelete({ _id: req.params.id, userId: req.user.id });
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * PATCH /api/transactions/:id
 * Manual category override by the user; remembers the correction for future transactions.
 */
router.patch('/:id', async (req, res) => {
  try {
    const { category } = req.body;
    if (!category || !CATEGORIES.includes(category)) {
      return res.status(400).json({ error: 'Valid category is required.' });
    }
    const updated = await Transaction.findOneAndUpdate(
      { _id: req.params.id, userId: req.user.id },
      { category, categorizedBy: 'user', isUnclear: false },
      { new: true }
    ).lean();
    if (!updated) return res.status(404).json({ error: 'Transaction not found.' });

    const plainDesc = decryptText(updated.description);

    // Remember correction for future transactions
    const pattern = extractRulePattern(plainDesc);
    let learnedRule = null;
    if (pattern && pattern.length >= 3) {
      learnedRule = await CategoryRule.findOneAndUpdate(
        { userId: req.user.id, pattern },
        {
          userId: req.user.id,
          pattern,
          category,
          sourceDescription: encryptText(plainDesc),
        },
        { upsert: true, new: true }
      ).lean();
    }

    res.json({
      transaction: decryptTx(updated),
      learnedRule: learnedRule
        ? { ...learnedRule, sourceDescription: plainDesc }
        : null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
