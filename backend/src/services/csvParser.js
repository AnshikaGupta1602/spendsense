import { parse } from 'csv-parse/sync';

const MONTH_MAP = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

const PII_COLUMN_PATTERNS = [
  /account\s*holder/i,
  /customer\s*name/i,
  /^name$/i,
  /address/i,
  /email/i,
  /phone|mobile/i,
  /pan\s*no/i,
  /aadhaar/i,
  /cif/i,
];

const ACCOUNT_NO_COLUMN_PATTERNS = [
  /account\s*(no|number|#)/i,
  /acct\s*(no|number)/i,
  /a\/c\s*(no|number)/i,
];

/**
 * Extract at most last 4 digits from an account number string.
 */
export function extractLast4Digits(raw) {
  if (!raw) return null;
  const digits = String(raw).replace(/\D/g, '');
  if (digits.length < 4) return null;
  return digits.slice(-4);
}

/**
 * Redact any long digit sequences (e.g. full account numbers) from description text.
 */
export function sanitizeDescription(text) {
  if (!text) return '';
  return String(text)
    .replace(/\b\d{9,18}\b/g, (match) => `XXXX${match.slice(-4)}`)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
}

/**
 * Clean Indian currency/amount strings (e.g. "₹ 1,25,000.50", "(450.00)", "INR 2,500").
 */
export function cleanAmount(raw) {
  if (raw === null || raw === undefined) return null;
  const str = String(raw).trim();
  if (!str || str === '-' || str === '--' || str.toLowerCase() === 'null') return null;

  const isNegative = str.startsWith('-') || (str.startsWith('(') && str.endsWith(')'));
  const cleaned = str.replace(/[₹,\s()INRrsRS+-]/g, '');
  const num = Number.parseFloat(cleaned);
  if (Number.isNaN(num)) return null;
  return isNegative ? -Math.abs(num) : Math.abs(num);
}

/**
 * Clean common Indian bank date formats into a valid JS Date.
 */
export function cleanDate(raw) {
  if (!raw) return null;
  const str = String(raw).trim();
  if (!str) return null;

  // YYYY-MM-DD or YYYY/MM/DD
  let m = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) {
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY or DD-MM-YY
  m = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/);
  if (m) {
    let year = Number(m[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;
    const month = Number(m[2]) - 1;
    const day = Number(m[1]);
    const d = new Date(year, month, day);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  // DD MMM YYYY or DD-MMM-YYYY or DD MMM YY
  m = str.match(/^(\d{1,2})[\s-]([A-Za-z]{3})[\s-](\d{2,4})/);
  if (m) {
    const month = MONTH_MAP[m[2].toLowerCase()];
    if (month !== undefined) {
      let year = Number(m[3]);
      if (year < 100) year += year >= 70 ? 1900 : 2000;
      const d = new Date(year, month, Number(m[1]));
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }

  const fallback = new Date(str);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

export const CATEGORIES = [
  'Rent',
  'Food',
  'Travel',
  'Shopping',
  'EMI',
  'Subscriptions',
  'Mess/Canteen',
  'Education',
  'Salary/Income',
  'Other',
];

/**
 * Extract a stable normalized pattern from a transaction description
 * so user category corrections are remembered for future matching transactions.
 */
export function extractRulePattern(description) {
  if (!description) return '';
  return String(description)
    .toLowerCase()
    .replace(/xxxx\d{4}/g, '')
    .replace(/\b\d{4,}\b/g, '')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\b(upi|imps|neft|rtgs|order|txn|ref|transfer|payment)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Categorize Indian transactions:
 * 1) User-remembered corrections (learnedRules)
 * 2) Rule-based matching into the 10 SpendSense categories
 * 3) Anything rules cannot classify is flagged isUnclear: true for LLM resolution
 */
export function categorizeTransaction(description, type, learnedRules = []) {
  const desc = (description || '').toLowerCase();
  const normalizedPattern = extractRulePattern(description);

  // 1. Check user-remembered category corrections first
  for (const rule of learnedRules) {
    if (!rule?.pattern || !rule?.category) continue;
    if (
      (normalizedPattern && normalizedPattern.includes(rule.pattern)) ||
      desc.includes(rule.pattern)
    ) {
      return { category: rule.category, isUnclear: false, categorizedBy: 'learned_rule' };
    }
  }

  // 2. Rule-based classification into exact 10 categories
  if (type === 'credit') {
    if (/salary|payroll|stipend|wages|upwork|fiverr|toptal|freelance|client|invoice|consult|razorpay|stripe|paypal|wise|payout|refund|cashback|reversal|interest|dividend|pocket\s*money|allowance/.test(desc)) {
      return { category: 'Salary/Income', isUnclear: false, categorizedBy: 'rule' };
    }
    // Generic incoming UPI/IMPS/NEFT -> let LLM classify
    return { category: 'Other', isUnclear: true, categorizedBy: 'pending' };
  }

  // Mess/Canteen checked before Food
  if (/\bmess\b|canteen|hostel\s*mess|tiffin|dabba/.test(desc)) {
    return { category: 'Mess/Canteen', isUnclear: false, categorizedBy: 'rule' };
  }
  if (/rent|pg\b|hostel|stanza|zolo|nobroker|flat|maintenance|landlord/.test(desc)) {
    return { category: 'Rent', isUnclear: false, categorizedBy: 'rule' };
  }
  if (/swiggy|zomato|eatsure|dominos|pizza|mcdonald|kfc|burger|starbucks|chaayos|chai|cafe|restaurant|biryani|bakery|blinkit|zepto|instamart|bigbasket|dmart|reliance\s*fresh|grofer|kirana|supermarket|grocery|milk|dairy/.test(desc)) {
    return { category: 'Food', isUnclear: false, categorizedBy: 'rule' };
  }
  if (/uber|ola|rapido|metro|dmrc|bmrc|irctc|redbus|indigo|vistara|air\s*india|flight|train|cab|auto|petrol|diesel|fuel|hpcl|bpcl|iocl|fastag|parking/.test(desc)) {
    return { category: 'Travel', isUnclear: false, categorizedBy: 'rule' };
  }
  if (/\bemi\b|loan|bajaj\s*finserv|slice|lazypay|simpl|kreditbee|installment|credit\s*card\s*bill/.test(desc)) {
    return { category: 'EMI', isUnclear: false, categorizedBy: 'rule' };
  }
  if (/netflix|spotify|youtube|prime\s*video|hotstar|disney|notion|chatgpt|openai|claude|adobe|figma|github|vercel|aws|icloud|google\s*one|jio|airtel|vodafone|\bvi\b|bsnl|broadband|wifi|recharge|subscription/.test(desc)) {
    return { category: 'Subscriptions', isUnclear: false, categorizedBy: 'rule' };
  }
  if (/udemy|coursera|unacademy|upgrad|scaler|college|tuition|exam|books|stationery|xerox|course|university/.test(desc)) {
    return { category: 'Education', isUnclear: false, categorizedBy: 'rule' };
  }
  if (/amazon|flipkart|myntra|ajio|nykaa|meesho|decathlon|croma|ikea|zudio|westside|mall/.test(desc)) {
    return { category: 'Shopping', isUnclear: false, categorizedBy: 'rule' };
  }

  // Rules could not classify -> leave for LLM
  return { category: 'Other', isUnclear: true, categorizedBy: 'pending' };
}

/**
 * Strip pre-header metadata lines (like Account Holder Name, Address, Full Account No)
 * while extracting at most the last 4 digits of the account number.
 */
function preprocessCsvLines(csvText) {
  const lines = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  let accountLast4 = null;
  let headerIdx = 0;

  for (let i = 0; i < Math.min(lines.length, 15); i++) {
    const line = lines[i].trim();
    if (!line) continue;

    // Check for account number in metadata
    if (/account\s*(no|number|#)|a\/c/i.test(line)) {
      const last4 = extractLast4Digits(line);
      if (last4) accountLast4 = last4;
    }

    // Heuristic: header row usually has >= 3 comma-separated columns with date/desc/amount keywords
    const cols = line.split(',').map((c) => c.trim().toLowerCase());
    const hasDate = cols.some((c) => /date/.test(c));
    const hasDesc = cols.some((c) => /desc|narration|particular|remark|detail/.test(c));
    const hasAmt = cols.some((c) => /amount|debit|credit|withdrawal|deposit/.test(c));

    if (cols.length >= 3 && hasDate && (hasDesc || hasAmt)) {
      headerIdx = i;
      break;
    }
  }

  const cleanedCsv = lines.slice(headerIdx).join('\n');
  return { cleanedCsv, accountLast4 };
}

/**
 * Detect known Indian bank CSV formats or return 'unknown' with suggested mapping.
 */
export function detectBankFormat(headers) {
  const normalized = headers.map((h) => h.trim().toLowerCase());
  const findCol = (patterns) => {
    for (const pat of patterns) {
      const idx = normalized.findIndex((h) => pat.test(h));
      if (idx !== -1) return headers[idx];
    }
    return '';
  };

  // HDFC Bank format
  if (
    normalized.some((h) => h === 'narration') &&
    normalized.some((h) => /withdrawal/i.test(h)) &&
    normalized.some((h) => /deposit/i.test(h))
  ) {
    return {
      detectedFormat: 'hdfc',
      formatLabel: 'HDFC Bank CSV',
      mapping: {
        date: findCol([/^date$/i, /txn\s*date/i]),
        description: findCol([/^narration$/i]),
        debitAmount: findCol([/withdrawal/i]),
        creditAmount: findCol([/deposit/i]),
        amount: '',
        type: '',
        balance: findCol([/closing\s*balance/i, /balance/i]),
      },
    };
  }

  // SBI format
  if (
    normalized.some((h) => /txn\s*date/i.test(h)) &&
    normalized.some((h) => /^debit$/i.test(h)) &&
    normalized.some((h) => /^credit$/i.test(h))
  ) {
    return {
      detectedFormat: 'sbi',
      formatLabel: 'SBI Bank CSV',
      mapping: {
        date: findCol([/txn\s*date/i, /date/i]),
        description: findCol([/description/i, /particulars/i]),
        debitAmount: findCol([/^debit$/i]),
        creditAmount: findCol([/^credit$/i]),
        amount: '',
        type: '',
        balance: findCol([/balance/i]),
      },
    };
  }

  // Standard SpendSense format: Date, Description, Amount, Type (Debit/Credit), optional Balance
  const hasDate = normalized.some((h) => /^date$/i.test(h));
  const hasDesc = normalized.some((h) => /^description$/i.test(h));
  const hasAmt = normalized.some((h) => /^amount$/i.test(h));
  const hasType = normalized.some((h) => /^type$/i.test(h) || /debit\/credit/i.test(h));

  if (hasDate && hasDesc && hasAmt && hasType) {
    return {
      detectedFormat: 'standard',
      formatLabel: 'Standard Statement CSV',
      mapping: {
        date: findCol([/^date$/i]),
        description: findCol([/^description$/i]),
        amount: findCol([/^amount$/i]),
        type: findCol([/^type$/i, /debit\/credit/i]),
        debitAmount: '',
        creditAmount: '',
        balance: findCol([/balance/i]),
      },
    };
  }

  // Unknown format: provide best-guess suggestions for manual column mapping
  return {
    detectedFormat: 'unknown',
    formatLabel: 'Unknown Format (Column Mapping Required)',
    mapping: {
      date: findCol([/date/i, /time/i]),
      description: findCol([/desc|narration|particular|remark|memo|detail/i]),
      amount: findCol([/^amount$/i, /amt|value/i]),
      type: findCol([/type|dr\/cr|debit\/credit/i]),
      debitAmount: findCol([/debit|withdrawal|dr\b/i]),
      creditAmount: findCol([/credit|deposit|cr\b/i]),
      balance: findCol([/balance|closing/i]),
    },
  };
}

/**
 * Parse CSV buffer/string into preview metadata (without saving).
 * Drops PII columns from sample preview.
 */
export function previewCsv(csvText) {
  const { cleanedCsv, accountLast4: metaLast4 } = preprocessCsvLines(csvText);

  const records = parse(cleanedCsv, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
  });

  if (!records.length) {
    throw new Error('CSV file contains no transaction rows.');
  }

  const allHeaders = Object.keys(records[0]);
  let accountLast4 = metaLast4;

  // Check if any column holds account number -> extract last 4 digits and exclude PII columns
  const accountCols = allHeaders.filter((h) => ACCOUNT_NO_COLUMN_PATTERNS.some((p) => p.test(h)));
  if (!accountLast4 && accountCols.length > 0) {
    accountLast4 = extractLast4Digits(records[0][accountCols[0]]);
  }

  const safeHeaders = allHeaders.filter(
    (h) =>
      !PII_COLUMN_PATTERNS.some((p) => p.test(h)) &&
      !ACCOUNT_NO_COLUMN_PATTERNS.some((p) => p.test(h))
  );

  const safeSampleRows = records.slice(0, 5).map((row) => {
    const cleanRow = {};
    for (const h of safeHeaders) {
      cleanRow[h] = sanitizeDescription(row[h]);
    }
    return cleanRow;
  });

  const detection = detectBankFormat(safeHeaders);

  return {
    totalRows: records.length,
    headers: safeHeaders,
    droppedPiiColumns: allHeaders.filter((h) => !safeHeaders.includes(h)),
    accountLast4,
    detectedFormat: detection.detectedFormat,
    formatLabel: detection.formatLabel,
    suggestedMapping: detection.mapping,
    sampleRows: safeSampleRows,
  };
}

/**
 * Parse full CSV using either detected or user-provided column mapping.
 */
export function parseTransactionsWithMapping(
  csvText,
  userMapping,
  bankFormat = 'custom',
  learnedRules = []
) {
  const { cleanedCsv, accountLast4: metaLast4 } = preprocessCsvLines(csvText);

  const records = parse(cleanedCsv, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    relax_column_count: true,
  });

  if (!records.length) {
    throw new Error('No rows found in CSV.');
  }

  const allHeaders = Object.keys(records[0]);
  let accountLast4 = metaLast4;
  const accountCols = allHeaders.filter((h) => ACCOUNT_NO_COLUMN_PATTERNS.some((p) => p.test(h)));
  if (!accountLast4 && accountCols.length > 0) {
    accountLast4 = extractLast4Digits(records[0][accountCols[0]]);
  }

  const transactions = [];
  let skippedRows = 0;

  for (const row of records) {
    const rawDate = userMapping.date ? row[userMapping.date] : null;
    const date = cleanDate(rawDate);
    if (!date) {
      skippedRows++;
      continue;
    }

    const description = sanitizeDescription(
      userMapping.description ? row[userMapping.description] : 'Transaction'
    ) || 'Transaction';

    let amount = null;
    let type = null;

    if (userMapping.debitAmount || userMapping.creditAmount) {
      const debitVal = userMapping.debitAmount ? cleanAmount(row[userMapping.debitAmount]) : null;
      const creditVal = userMapping.creditAmount ? cleanAmount(row[userMapping.creditAmount]) : null;

      if (debitVal && Math.abs(debitVal) > 0) {
        amount = Math.abs(debitVal);
        type = 'debit';
      } else if (creditVal && Math.abs(creditVal) > 0) {
        amount = Math.abs(creditVal);
        type = 'credit';
      }
    } else if (userMapping.amount) {
      const rawAmt = cleanAmount(row[userMapping.amount]);
      if (rawAmt !== null && rawAmt !== 0) {
        amount = Math.abs(rawAmt);
        const rawType = userMapping.type ? String(row[userMapping.type] || '').trim().toLowerCase() : '';
        if (/^(cr|credit|c|deposit|in|plus)/.test(rawType)) {
          type = 'credit';
        } else if (/^(dr|debit|d|withdrawal|out|minus)/.test(rawType)) {
          type = 'debit';
        } else {
          type = rawAmt < 0 ? 'debit' : 'credit';
        }
      }
    }

    if (!amount || !type) {
      skippedRows++;
      continue;
    }

    const balance = userMapping.balance ? cleanAmount(row[userMapping.balance]) : null;
    const { category, isUnclear, categorizedBy } = categorizeTransaction(
      description,
      type,
      learnedRules
    );

    transactions.push({
      date,
      description,
      amount,
      type,
      balance,
      category,
      categorizedBy,
      isUnclear,
      bankFormat,
      accountLast4,
    });
  }

  return {
    transactions,
    skippedRows,
    accountLast4,
  };
}
