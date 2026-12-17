import test from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanAmount,
  cleanDate,
  extractLast4Digits,
  extractRulePattern,
  categorizeTransaction,
  previewCsv,
  parseTransactionsWithMapping,
} from '../src/services/csvParser.js';

test('cleanAmount handles Indian formatting, currency symbols, and parentheses', () => {
  assert.equal(cleanAmount('₹ 1,25,000.50'), 125000.5);
  assert.equal(cleanAmount('INR 2,500'), 2500);
  assert.equal(cleanAmount('(450.00)'), -450);
  assert.equal(cleanAmount('-'), null);
});

test('cleanDate parses DD/MM/YYYY, DD-MMM-YYYY, and YYYY-MM-DD', () => {
  const d1 = cleanDate('15/11/2026');
  assert.equal(d1.getFullYear(), 2026);
  assert.equal(d1.getMonth(), 10);
  assert.equal(d1.getDate(), 15);

  const d2 = cleanDate('05-Nov-2026');
  assert.equal(d2.getFullYear(), 2026);
  assert.equal(d2.getMonth(), 10);
  assert.equal(d2.getDate(), 5);

  const d3 = cleanDate('2026-11-20');
  assert.equal(d3.getFullYear(), 2026);
  assert.equal(d3.getMonth(), 10);
  assert.equal(d3.getDate(), 20);
});

test('previewCsv strips PII columns & metadata and keeps at most last 4 digits of account number', () => {
  const hdfcCsv = [
    'Account Holder Name: Aarav Sharma',
    'Address: Koramangala, Bengaluru',
    'Account No: 50100123456789',
    'Date,Narration,Value Dat,Withdrawal Amt.,Deposit Amt.,Closing Balance,Customer Name',
    '01/11/2026,UPI-SWIGGY-ORDER,01/11/2026,349.00,,24651.00,Aarav Sharma',
    '02/11/2026,NEFT-STIPEND-ACME,02/11/2026,,15000.00,39651.00,Aarav Sharma',
  ].join('\n');

  const preview = previewCsv(hdfcCsv);
  assert.equal(preview.detectedFormat, 'hdfc');
  assert.equal(preview.accountLast4, '6789');
  assert.ok(!preview.headers.includes('Customer Name'));
  assert.ok(preview.droppedPiiColumns.includes('Customer Name'));
});

test('parseTransactionsWithMapping handles unknown format custom mapping and flags unclear UPI', () => {
  const customCsv = [
    'Posted On,Memo,INR Value,Dr/Cr,Running Bal',
    '03-11-2026,UPI/987654321012/TRANSFER,1200,Dr,18800',
    '04-11-2026,ZOMATO ORDER 4421,420,Debit,18380',
  ].join('\n');

  const preview = previewCsv(customCsv);
  assert.equal(preview.detectedFormat, 'unknown');

  const { transactions } = parseTransactionsWithMapping(customCsv, {
    date: 'Posted On',
    description: 'Memo',
    amount: 'INR Value',
    type: 'Dr/Cr',
    balance: 'Running Bal',
  }, 'custom');

  assert.equal(transactions.length, 2);
  assert.equal(transactions[0].type, 'debit');
  assert.equal(transactions[0].isUnclear, true);
  assert.equal(transactions[0].description.includes('987654321012'), false);
  assert.equal(transactions[1].category, 'Food');
  assert.equal(transactions[1].categorizedBy, 'rule');
});

test('categorizeTransaction covers exact 10 categories and applies remembered user rules first', () => {
  assert.equal(categorizeTransaction('HOSTEL MESS BILL NOV', 'debit').category, 'Mess/Canteen');
  assert.equal(categorizeTransaction('UBER INDIA RIDES', 'debit').category, 'Travel');
  assert.equal(categorizeTransaction('BAJAJ FINSERV EMI', 'debit').category, 'EMI');
  assert.equal(categorizeTransaction('UDEMY COURSE', 'debit').category, 'Education');
  assert.equal(categorizeTransaction('SPOTIFY INDIA', 'debit').category, 'Subscriptions');
  assert.equal(categorizeTransaction('MYNTRA FASHION', 'debit').category, 'Shopping');
  assert.equal(categorizeTransaction('ZOLO PG RENT', 'debit').category, 'Rent');
  assert.equal(categorizeTransaction('ACME STIPEND', 'credit').category, 'Salary/Income');

  const pattern = extractRulePattern('UPI-9876543210-RAJU CHAIWALA');
  assert.equal(pattern, 'raju chaiwala');

  const learned = [{ pattern, category: 'Mess/Canteen' }];
  const res = categorizeTransaction('UPI-1122334455-RAJU CHAIWALA', 'debit', learned);
  assert.equal(res.category, 'Mess/Canteen');
  assert.equal(res.categorizedBy, 'learned_rule');
  assert.equal(res.isUnclear, false);
});

test('extractLast4Digits returns last 4 digits or null', () => {
  assert.equal(extractLast4Digits('50100123456789'), '6789');
  assert.equal(extractLast4Digits('123'), null);
});
