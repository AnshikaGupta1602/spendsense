import React, { useState } from 'react';
import { Target, Plus, Trash2, HeartPulse, Shield, Wallet, AlertTriangle } from 'lucide-react';
import { formatINR } from '../utils/sampleCsvs.js';
import { apiFetch } from '../utils/api.js';
import { t } from '../utils/i18n.js';

const BUDGET_CATEGORIES = [
  'Rent',
  'Food',
  'Travel',
  'Shopping',
  'EMI',
  'Subscriptions',
  'Mess/Canteen',
  'Education',
  'Other',
];

function computeRequiredMonthly(targetAmount, currentAmount, targetDate) {
  const remaining = Math.max(0, targetAmount - currentAmount);
  if (remaining === 0) return 0;
  if (!targetDate) return null;
  const now = new Date();
  const target = new Date(targetDate);
  const monthsLeft = Math.max(
    1,
    (target.getFullYear() - now.getFullYear()) * 12 + (target.getMonth() - now.getMonth())
  );
  return Math.ceil(remaining / monthsLeft);
}

export default function GoalsPanel({ goals, budgets = [], summary, onRefresh, lang = 'en' }) {
  const [title, setTitle] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [category, setCategory] = useState('Emergency Fund');
  const [loading, setLoading] = useState(false);

  const [budgetCat, setBudgetCat] = useState('Food');
  const [budgetLimit, setBudgetLimit] = useState('');
  const [savingBudget, setSavingBudget] = useState(false);

  async function handleCreateGoal(e) {
    e.preventDefault();
    if (!title.trim() || !targetAmount) return;
    setLoading(true);
    try {
      await apiFetch('/api/goals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          targetAmount: Number(targetAmount),
          currentAmount: Number(currentAmount) || 0,
          targetDate: targetDate || null,
          category,
        }),
      });
      setTitle('');
      setTargetAmount('');
      setCurrentAmount('');
      setTargetDate('');
      await onRefresh();
    } finally {
      setLoading(false);
    }
  }

  async function handleAddContribution(id, amount) {
    await apiFetch(`/api/goals/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ addAmount: amount }),
    });
    await onRefresh();
  }

  async function handleDeleteGoal(id) {
    await apiFetch(`/api/goals/${id}`, { method: 'DELETE' });
    await onRefresh();
  }

  async function handleSaveBudget(e) {
    e.preventDefault();
    if (!budgetLimit || Number(budgetLimit) <= 0) return;
    setSavingBudget(true);
    try {
      await apiFetch('/api/budgets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: budgetCat,
          monthlyLimit: Number(budgetLimit),
        }),
      });
      setBudgetLimit('');
      await onRefresh();
    } finally {
      setSavingBudget(false);
    }
  }

  async function handleDeleteBudget(id) {
    await apiFetch(`/api/budgets/${id}`, { method: 'DELETE' });
    await onRefresh();
  }

  const health = summary?.financialHealth || {
    score: 0,
    emergencyMonths: 0,
    emergencyCorpus: 0,
    avgMonthlyExpense: 0,
    emiPct: 0,
    breakdown: { savingsRateScore: 0, emiBurdenScore: 0, emergencyFundScore: 0 },
  };
  const safePerDay = summary?.smartInsights?.safeToSpendPerDay || 0;

  return (
    <div>
      {/* Financial Health, Emergency Fund & Safe-to-Spend */}
      <div className="grid-3" style={{ marginBottom: '1.25rem' }}>
        <div className="card">
          <div className="kpi-label">
            <HeartPulse size={15} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            {t(lang, 'healthScore')}
          </div>
          <div className="kpi-value" style={{ color: health.score >= 70 ? '#059669' : health.score >= 40 ? '#d97706' : '#dc2626' }}>
            {health.score} / 100
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
            Savings: {health.breakdown.savingsRateScore}/40 • EMI ({health.emiPct}%): {health.breakdown.emiBurdenScore}/30 • Emergency: {health.breakdown.emergencyFundScore}/30
          </div>
        </div>

        <div className="card">
          <div className="kpi-label">
            <Shield size={15} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            Emergency Fund Tracker
          </div>
          <div className="kpi-value" style={{ color: health.emergencyMonths >= 3 ? '#059669' : '#d97706' }}>
            {health.emergencyMonths} months
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
            Buffer: {formatINR(health.emergencyCorpus)} (avg spend {formatINR(health.avgMonthlyExpense)}/mo)
          </div>
        </div>

        <div className="card">
          <div className="kpi-label">
            <Wallet size={15} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            {t(lang, 'safeToSpend')}
          </div>
          <div className="kpi-value" style={{ color: '#4f46e5' }}>{formatINR(safePerDay)}</div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
            For the remaining {summary?.smartInsights?.daysLeftInMonth || 1} day(s) this month
          </div>
        </div>
      </div>

      {/* Monthly Budgets */}
      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <h2 className="card-title">Monthly Category Budgets (80% Warning)</h2>
        <form
          onSubmit={handleSaveBudget}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
            gap: '0.75rem',
            alignItems: 'end',
            marginBottom: '1rem',
          }}
        >
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Category</label>
            <select className="input" value={budgetCat} onChange={(e) => setBudgetCat(e.target.value)}>
              {BUDGET_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Monthly Limit (₹)</label>
            <input
              type="number"
              className="input"
              placeholder="e.g., 5000"
              value={budgetLimit}
              onChange={(e) => setBudgetLimit(e.target.value)}
              min="1"
              required
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={savingBudget}>
            <Plus size={16} />
            {savingBudget ? 'Saving...' : 'Set Budget'}
          </button>
        </form>

        {budgets.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', margin: 0 }}>
            No category budgets set yet. Add one above to get alerts at 80% usage.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {budgets.map((b) => (
              <div
                key={b._id}
                style={{
                  padding: '0.75rem',
                  borderRadius: '10px',
                  background: 'var(--surface-muted)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <div>
                    <strong>{b.category}</strong>{' '}
                    <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                      ({formatINR(b.spent)} / {formatINR(b.monthlyLimit)} • {b.percentage}%)
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    {b.exceeded && (
                      <span className="badge badge-warn" style={{ background: 'var(--danger-soft)', color: '#dc2626' }}>
                        <AlertTriangle size={12} /> Exceeded
                      </span>
                    )}
                    {b.warning80 && !b.exceeded && (
                      <span className="badge badge-warn">
                        <AlertTriangle size={12} /> 80%+ Warning
                      </span>
                    )}
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleDeleteBudget(b._id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{
                      width: `${Math.min(100, b.percentage)}%`,
                      background: b.exceeded ? '#dc2626' : b.warning80 ? '#d97706' : undefined,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Savings Goals */}
      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <h2 className="card-title">
          <span>
            <Target size={18} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Create a Savings Goal
          </span>
        </h2>

        <form
          onSubmit={handleCreateGoal}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
            gap: '0.75rem',
            alignItems: 'end',
          }}
        >
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Goal Name</label>
            <input
              type="text"
              className="input"
              placeholder="e.g., Laptop / Emergency Fund"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Target Amount (₹)</label>
            <input
              type="number"
              className="input"
              placeholder="50000"
              value={targetAmount}
              onChange={(e) => setTargetAmount(e.target.value)}
              min="1"
              required
            />
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Already Saved (₹)</label>
            <input
              type="number"
              className="input"
              placeholder="10000"
              value={currentAmount}
              onChange={(e) => setCurrentAmount(e.target.value)}
              min="0"
            />
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Target Date</label>
            <input
              type="date"
              className="input"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
            />
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Category</label>
            <select className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="Emergency Fund">Emergency Fund</option>
              <option value="Gadget / Laptop">Gadget / Laptop</option>
              <option value="Education / Course">Education / Course</option>
              <option value="Travel / Trip">Travel / Trip</option>
              <option value="Tax Buffer">Tax Buffer</option>
            </select>
          </div>
          <button type="submit" className="btn btn-primary" disabled={loading}>
            <Plus size={16} />
            {loading ? 'Saving...' : 'Add Goal'}
          </button>
        </form>
      </div>

      {goals.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
          No goals added yet. Start with a 3-month Emergency Fund, Laptop fund, or Tax Buffer.
        </div>
      ) : (
        <div className="grid-2">
          {goals.map((goal) => {
            const pct = Math.min(100, Math.round((goal.currentAmount / goal.targetAmount) * 100));
            const remaining = Math.max(0, goal.targetAmount - goal.currentAmount);
            const requiredMonthly = computeRequiredMonthly(
              goal.targetAmount,
              goal.currentAmount,
              goal.targetDate
            );

            return (
              <div className="card" key={goal._id}>
                <div className="card-title">
                  <span>{goal.title}</span>
                  <span className="badge badge-info">{goal.category}</span>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem' }}>
                  <span>Saved: <strong>{formatINR(goal.currentAmount)}</strong></span>
                  <span>Target: <strong>{formatINR(goal.targetAmount)}</strong></span>
                </div>

                <div className="progress-track">
                  <div className="progress-fill" style={{ width: `${pct}%` }} />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'var(--text-muted)', flexWrap: 'wrap', gap: '0.35rem' }}>
                  <span>{pct}% complete</span>
                  <span>
                    {remaining === 0
                      ? 'Goal reached!'
                      : requiredMonthly !== null
                      ? `Need ${formatINR(requiredMonthly)}/mo`
                      : `${formatINR(remaining)} remaining`}
                  </span>
                </div>

                {goal.targetDate && (
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                    Target Date: {new Date(goal.targetDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                  </div>
                )}

                <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.9rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleAddContribution(goal._id, 500)}
                  >
                    + ₹500
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleAddContribution(goal._id, 2000)}
                  >
                    + ₹2,000
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    style={{ marginLeft: 'auto' }}
                    onClick={() => handleDeleteGoal(goal._id)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
