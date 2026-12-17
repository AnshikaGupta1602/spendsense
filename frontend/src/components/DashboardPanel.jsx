import React, { useState } from 'react';
import { apiFetch } from '../utils/api.js';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  Legend,
} from 'recharts';
import { Sparkles, AlertCircle, UploadCloud, Printer, Search, TrendingUp, AlertTriangle, Repeat } from 'lucide-react';
import { formatINR } from '../utils/sampleCsvs.js';
import { t } from '../utils/i18n.js';

const PIE_COLORS = [
  '#0f766e',
  '#4f46e5',
  '#f59e0b',
  '#ec4899',
  '#0ea5e9',
  '#10b981',
  '#8b5cf6',
  '#64748b',
];

const CATEGORIES = [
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

const SOURCE_LABELS = {
  learned_rule: { label: 'Remembered', cls: 'badge-info' },
  rule: { label: 'Rule', cls: 'badge-ok' },
  llm: { label: 'AI', cls: 'badge-info' },
  user: { label: 'User', cls: 'badge-ok' },
};

export default function DashboardPanel({ summary, transactions, onRefresh, onGoUpload, lang = 'en' }) {
  const [resolving, setResolving] = useState(false);
  const [aiMessage, setAiMessage] = useState('');
  const [filterUnclear, setFilterUnclear] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');

  async function handleResolveUnclear() {
    setResolving(true);
    setAiMessage('');
    try {
      const res = await apiFetch('/api/transactions/resolve-unclear', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to resolve');
      setAiMessage(`Resolved ${data.resolvedCount} unclear transactions (${data.provider}).`);
      await onRefresh();
    } catch (err) {
      setAiMessage(`Error: ${err.message}`);
    } finally {
      setResolving(false);
    }
  }

  async function handleCategoryChange(id, category) {
    const res = await apiFetch(`/api/transactions/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category }),
    });
    const data = await res.json();
    if (res.ok && data.learnedRule) {
      setAiMessage(
        `Updated to "${category}" and remembered rule "${data.learnedRule.pattern}" for future transactions.`
      );
    }
    await onRefresh();
  }

  if (!summary || summary.transactionCount === 0) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '3rem 1.5rem' }}>
        <UploadCloud size={40} color="#0f766e" style={{ marginBottom: '0.75rem' }} />
        <h2 style={{ margin: '0 0 0.5rem 0' }}>No Transactions Yet</h2>
        <p style={{ color: 'var(--text-muted)', maxWidth: '460px', margin: '0 auto 1.25rem auto' }}>
          Upload your bank statement CSV (or load one of the built-in HDFC/SBI samples) to see your spending
          breakdown, monthly cashflow, and AI-powered insights.
        </p>
        <button type="button" className="btn btn-primary" onClick={onGoUpload}>
          Upload Bank Statement CSV
        </button>
      </div>
    );
  }

  const displayedTxs = transactions.filter((tx) => {
    if (filterUnclear && !tx.isUnclear) return false;
    if (filterCategory !== 'all' && tx.category !== filterCategory) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      if (!String(tx.description || '').toLowerCase().includes(q)) return false;
    }
    if (dateFrom) {
      if (new Date(tx.date) < new Date(dateFrom)) return false;
    }
    if (dateTo) {
      const toEnd = new Date(dateTo);
      toEnd.setHours(23, 59, 59, 999);
      if (new Date(tx.date) > toEnd) return false;
    }
    if (minAmount !== '' && tx.amount < Number(minAmount)) return false;
    if (maxAmount !== '' && tx.amount > Number(maxAmount)) return false;
    return true;
  });

  const smart = summary.smartInsights || {};
  const mom = summary.monthOverMonth;

  return (
    <div>
      <div className="no-print" style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '0.9rem' }}>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>
          <Printer size={15} />
          {t(lang, 'exportPdf')}
        </button>
      </div>

      {smart.runwayWarning && (
        <div className="alert alert-danger" style={{ marginBottom: '1rem' }}>
          <AlertTriangle size={18} style={{ flexShrink: 0 }} />
          <span>{smart.runwayWarning.message}</span>
        </div>
      )}

      <div className="grid-4">
        <div className="card">
          <div className="kpi-label">{t(lang, 'totalIncome')}</div>
          <div className="kpi-value" style={{ color: '#059669' }}>{formatINR(summary.totalIncome)}</div>
        </div>
        <div className="card">
          <div className="kpi-label">{t(lang, 'totalSpending')}</div>
          <div className="kpi-value" style={{ color: '#dc2626' }}>{formatINR(summary.totalExpense)}</div>
        </div>
        <div className="card">
          <div className="kpi-label">{t(lang, 'netSavings')} ({summary.savingsRate}%)</div>
          <div className="kpi-value" style={{ color: summary.netSavings >= 0 ? '#0f766e' : '#dc2626' }}>
            {formatINR(summary.netSavings)}
          </div>
        </div>
        <div className="card">
          <div className="kpi-label">{t(lang, 'safeToSpend')}</div>
          <div className="kpi-value" style={{ color: '#4f46e5' }}>
            {formatINR(smart.safeToSpendPerDay || 0)}
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h3 className="card-title">Monthly Income vs Expense</h3>
          <div style={{ width: '100%', height: 260 }}>
            <ResponsiveContainer>
              <BarChart data={summary.monthlyTrend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis fontSize={12} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(val) => formatINR(val)} />
                <Legend />
                <Bar dataKey="income" name="Income" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expense" name="Expense" fill="#f43f5e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="card">
          <h3 className="card-title">Spending by Category</h3>
          <div style={{ width: '100%', height: 260 }}>
            <ResponsiveContainer>
              <PieChart>
                <Pie
                  data={summary.categoryBreakdown.slice(0, 7)}
                  dataKey="amount"
                  nameKey="category"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={90}
                  paddingAngle={2}
                >
                  {summary.categoryBreakdown.slice(0, 7).map((entry, index) => (
                    <Cell key={entry.category} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(val) => formatINR(val)} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {summary.balanceSeries?.length > 1 && (
        <div className="card" style={{ marginBottom: '1.25rem' }}>
          <h3 className="card-title">Account Balance Trend</h3>
          <div style={{ width: '100%', height: 220 }}>
            <ResponsiveContainer>
              <AreaChart data={summary.balanceSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="date" fontSize={12} />
                <YAxis fontSize={12} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(val) => formatINR(val)} />
                <Area
                  type="monotone"
                  dataKey="balance"
                  name="Closing Balance"
                  stroke="#0f766e"
                  fill="#ccfbf1"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="grid-2" style={{ marginBottom: '1.25rem' }}>
        <div className="card">
          <h3 className="card-title">
            <span>{t(lang, 'topMerchants')}</span>
          </h3>
          {summary.topMerchants?.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {summary.topMerchants.slice(0, 6).map((m) => (
                <div
                  key={m.merchant}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '0.45rem 0.6rem',
                    background: 'var(--surface-muted)',
                    borderRadius: '8px',
                    fontSize: '0.88rem',
                  }}
                >
                  <div>
                    <strong>{m.merchant}</strong>{' '}
                    <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                      ({m.count}x • {m.category})
                    </span>
                  </div>
                  <strong>{formatINR(m.amount)}</strong>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>No merchant spend data yet.</p>
          )}
        </div>

        <div className="card">
          <h3 className="card-title">
            <span>
              <TrendingUp size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              {t(lang, 'monthComparison')}
            </span>
          </h3>
          {mom ? (
            <div>
              <p style={{ fontSize: '0.88rem', marginTop: 0 }}>
                Comparing <strong>{mom.previousMonth}</strong> vs <strong>{mom.currentMonth}</strong>:{' '}
                {mom.expenseChangePct !== null && (
                  <span>
                    Overall spending is{' '}
                    <strong style={{ color: mom.expenseChangePct > 0 ? '#dc2626' : '#059669' }}>
                      {mom.expenseChangePct > 0 ? `up ${mom.expenseChangePct}%` : `down ${Math.abs(mom.expenseChangePct)}%`}
                    </strong>
                    .
                  </span>
                )}
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                {mom.categoryComparisons.slice(0, 6).map((c) => (
                  <span
                    key={c.category}
                    className={`badge ${c.changePct > 0 ? 'badge-warn' : 'badge-ok'}`}
                    style={{ fontSize: '0.8rem', padding: '0.35rem 0.6rem' }}
                  >
                    {c.message}
                  </span>
                ))}
              </div>
            </div>
          ) : (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
              Upload at least 2 months of statements to see month-to-month comparisons (e.g., &ldquo;Food is up 20%&rdquo;).
            </p>
          )}
        </div>
      </div>

      <div className="grid-2" style={{ marginBottom: '1.25rem' }}>
        <div className="card">
          <h3 className="card-title">
            <span>
              <Repeat size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              Recurring Payments &amp; Subscriptions
            </span>
            <span className="badge badge-info">{formatINR(smart.recurringMonthlyTotal || 0)}/mo</span>
          </h3>
          {smart.recurring?.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              {smart.recurring.slice(0, 5).map((r) => (
                <div
                  key={r.merchant}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.86rem',
                    padding: '0.4rem 0.55rem',
                    background: 'var(--surface-muted)',
                    borderRadius: '8px',
                  }}
                >
                  <span>
                    <strong>{r.merchant}</strong> ({r.category})
                  </span>
                  <span>{formatINR(r.averageAmount)}/mo</span>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>No recurring subscriptions detected yet.</p>
          )}
        </div>

        <div className="card">
          <h3 className="card-title">
            <span>
              <AlertTriangle size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
              Anomaly &amp; Duplicate Alerts
            </span>
          </h3>
          {smart.anomalies?.length ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {smart.anomalies.slice(0, 4).map((a, idx) => (
                <div key={idx} className="alert alert-warning" style={{ margin: 0, fontSize: '0.84rem' }}>
                  {a.message}
                </div>
              ))}
            </div>
          ) : (
            <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem' }}>
              No duplicate charges or unusual spending spikes detected.
            </p>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-title" style={{ flexWrap: 'wrap' }}>
          <span>Transactions ({displayedTxs.length})</span>
          <div className="no-print" style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setFilterUnclear((v) => !v)}
            >
              {filterUnclear ? 'Show All' : `Filter Unclear (${summary.unclearCount})`}
            </button>
            {summary.unclearCount > 0 && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleResolveUnclear}
                disabled={resolving}
              >
                <Sparkles size={14} />
                {resolving ? 'Resolving...' : 'Resolve Unclear with AI'}
              </button>
            )}
          </div>
        </div>

        {aiMessage && (
          <div className="alert alert-success" style={{ marginBottom: '0.85rem' }}>
            <Sparkles size={16} />
            <span>{aiMessage}</span>
          </div>
        )}

        <div
          className="no-print"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
            gap: '0.55rem',
            marginBottom: '0.9rem',
          }}
        >
          <div style={{ position: 'relative' }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: 11, color: 'var(--text-muted)' }} />
            <input
              type="text"
              className="input"
              style={{ paddingLeft: '2rem' }}
              placeholder="Search merchant..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
          <select className="input" value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}>
            <option value="all">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <input type="date" className="input" title="From Date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          <input type="date" className="input" title="To Date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          <input type="number" className="input" placeholder="Min ₹" value={minAmount} onChange={(e) => setMinAmount(e.target.value)} />
          <input type="number" className="input" placeholder="Max ₹" value={maxAmount} onChange={(e) => setMaxAmount(e.target.value)} />
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Description</th>
                <th>Type</th>
                <th>Amount</th>
                <th>Category</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {displayedTxs.map((tx) => (
                <tr key={tx._id}>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {new Date(tx.date).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: '2-digit',
                    })}
                  </td>
                  <td>
                    <div>{tx.description}</div>
                    {tx.aiReason && (
                      <div style={{ fontSize: '0.75rem', color: '#4f46e5' }}>AI: {tx.aiReason}</div>
                    )}
                  </td>
                  <td>
                    <span className={`badge ${tx.type === 'credit' ? 'badge-ok' : 'badge-warn'}`}>
                      {tx.type === 'credit' ? 'Credit' : 'Debit'}
                    </span>
                  </td>
                  <td style={{ fontWeight: 600, color: tx.type === 'credit' ? '#059669' : '#0f172a' }}>
                    {tx.type === 'credit' ? '+' : '-'}{formatINR(tx.amount)}
                  </td>
                  <td>
                    <select
                      value={tx.category}
                      onChange={(e) => handleCategoryChange(tx._id, e.target.value)}
                      style={{ width: 'auto', minWidth: '150px', padding: '0.3rem 0.5rem', fontSize: '0.8rem' }}
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    {tx.isUnclear ? (
                      <span className="badge badge-warn">
                        <AlertCircle size={12} /> Unclear
                      </span>
                    ) : (
                      <span className={`badge ${SOURCE_LABELS[tx.categorizedBy]?.cls || 'badge-ok'}`}>
                        {SOURCE_LABELS[tx.categorizedBy]?.label || 'Rule'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
