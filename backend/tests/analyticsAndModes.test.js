import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSummary,
  detectSmartInsights,
  computeFinancialHealth,
  computeModeInsights,
} from '../src/services/analyticsService.js';
import { answerMoneyQuestion } from '../src/services/llmService.js';

const SAMPLE_TXS = [
  { date: new Date('2026-10-01'), description: 'NEFT SALARY OCT', amount: 50000, type: 'credit', category: 'Salary/Income', balance: 60000 },
  { date: new Date('2026-10-05'), description: 'UPI-SWIGGY ORDER', amount: 1000, type: 'debit', category: 'Food', balance: 59000 },
  { date: new Date('2026-10-10'), description: 'NETFLIX INDIA', amount: 499, type: 'debit', category: 'Subscriptions', balance: 58501 },
  { date: new Date('2026-11-01'), description: 'NEFT SALARY NOV', amount: 50000, type: 'credit', category: 'Salary/Income', balance: 108501 },
  { date: new Date('2026-11-05'), description: 'UPI-SWIGGY ORDER', amount: 1200, type: 'debit', category: 'Food', balance: 107301 },
  { date: new Date('2026-11-06'), description: 'UPI-SWIGGY ORDER', amount: 1200, type: 'debit', category: 'Food', balance: 106101 },
  { date: new Date('2026-11-10'), description: 'NETFLIX INDIA', amount: 499, type: 'debit', category: 'Subscriptions', balance: 105602 },
  { date: new Date('2026-11-15'), description: 'HDFC EMI LAPTOP', amount: 5000, type: 'debit', category: 'EMI', balance: 100602 },
];

test('buildSummary computes topMerchants and monthOverMonth comparisons', () => {
  const summary = buildSummary(SAMPLE_TXS);
  assert.equal(summary.totalIncome, 100000);
  assert.equal(summary.totalExpense, 9398);
  assert.ok(summary.topMerchants.length > 0);
  assert.ok(summary.monthOverMonth);
  const foodComp = summary.monthOverMonth.categoryComparisons.find((c) => c.category === 'Food');
  assert.ok(foodComp);
  assert.equal(foodComp.changePct, 140);
  assert.equal(foodComp.message, 'Food is up 140%');
});

test('detectSmartInsights finds recurring subscriptions and duplicate charges', () => {
  const smart = detectSmartInsights(SAMPLE_TXS, [{ category: 'Food', monthlyLimit: 3000 }], new Date('2026-11-20'));
  assert.ok(smart.recurring.some((r) => r.merchant === 'NETFLIX INDIA'));
  assert.ok(smart.recurringMonthlyTotal >= 499);
  assert.ok(smart.anomalies.some((a) => a.type === 'duplicate'));
  assert.ok(smart.safeToSpendPerDay >= 0);
});

test('computeFinancialHealth returns score out of 100 and emergency months', () => {
  const summary = buildSummary(SAMPLE_TXS);
  const health = computeFinancialHealth(summary, SAMPLE_TXS, [
    { title: 'Emergency Fund', category: 'Emergency Fund', currentAmount: 30000 },
  ]);
  assert.ok(health.score >= 0 && health.score <= 100);
  assert.ok(health.emergencyMonths > 0);
});

test('computeModeInsights returns tailored metrics for student, first_job, and freelancer', () => {
  const student = computeModeInsights(
    [
      { date: new Date('2026-11-01'), description: 'PARENTS POCKET MONEY', amount: 10000, type: 'credit', category: 'Salary/Income' },
      { date: new Date('2026-11-07'), description: 'HOSTEL MESS BILL', amount: 3000, type: 'debit', category: 'Mess/Canteen' },
    ],
    'student'
  );
  assert.equal(student.mode, 'student');
  assert.equal(student.messCanteenSpend, 3000);
  assert.equal(student.incomeSources.find((s) => s.source === 'Parents').amount, 10000);

  const firstJob = computeModeInsights(SAMPLE_TXS, 'first_job');
  assert.equal(firstJob.mode, 'first_job');
  assert.equal(firstJob.recommended503020.needs, 25000);

  const freelancer = computeModeInsights(SAMPLE_TXS, 'freelancer');
  assert.equal(freelancer.mode, 'freelancer');
  assert.equal(freelancer.advanceTaxSchedule.length, 4);
});

test('answerMoneyQuestion answers category spend questions from user data with disclaimer', async () => {
  const summary = buildSummary(SAMPLE_TXS);
  const res = await answerMoneyQuestion('How much did I spend on Food?', summary, SAMPLE_TXS, {});
  assert.ok(res.answer.includes('Food'));
  assert.ok(res.answer.includes('3,400'));
  assert.equal(res.disclaimer, 'General information, not financial or tax advice.');
});
