import React, { useState } from 'react';
import { GraduationCap, Briefcase, Laptop, Calculator, Trophy, Plus, CheckCircle2, Trash2 } from 'lucide-react';
import { formatINR } from '../utils/sampleCsvs.js';
import { apiFetch } from '../utils/api.js';
import { t } from '../utils/i18n.js';

const MODE_OPTIONS = [
  { id: 'student', label: 'Student Mode', icon: GraduationCap },
  { id: 'first_job', label: 'First-Job Mode', icon: Briefcase },
  { id: 'freelancer', label: 'Freelancer Mode', icon: Laptop },
];

export default function ModePanel({
  user,
  summary,
  challenges = [],
  onModeChange,
  onRefresh,
  lang = 'en',
}) {
  const mode = user?.mode || 'student';
  const insights = summary?.modeInsights || {};

  // Student challenge state
  const [challengeTitle, setChallengeTitle] = useState('');
  const [savingChallenge, setSavingChallenge] = useState(false);

  // First-job SIP calculator state
  const [sipMonthly, setSipMonthly] = useState(5000);
  const [sipRate, setSipRate] = useState(12);
  const [sipYears, setSipYears] = useState(5);

  const months = sipYears * 12;
  const r = sipRate / 12 / 100;
  const sipFutureValue =
    r > 0
      ? Math.round(sipMonthly * ((Math.pow(1 + r, months) - 1) / r) * (1 + r))
      : Math.round(sipMonthly * months);
  const sipInvested = sipMonthly * months;
  const sipGain = Math.max(0, sipFutureValue - sipInvested);

  async function handleCreateQuickGoal(title, targetAmount, category) {
    await apiFetch('/api/goals', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, targetAmount, currentAmount: 0, category, persona: 'student' }),
    });
    await onRefresh();
  }

  async function handleAddChallenge(titleText) {
    const finalTitle = (titleText || challengeTitle).trim();
    if (!finalTitle) return;
    setSavingChallenge(true);
    try {
      await apiFetch('/api/challenges', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: finalTitle, targetDays: 7 }),
      });
      if (!titleText) setChallengeTitle('');
      await onRefresh();
    } finally {
      setSavingChallenge(false);
    }
  }

  async function handleChallengeStep(id, delta) {
    await apiFetch(`/api/challenges/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ delta }),
    });
    await onRefresh();
  }

  async function handleDeleteChallenge(id) {
    await apiFetch(`/api/challenges/${id}`, { method: 'DELETE' });
    await onRefresh();
  }

  return (
    <div>
      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <div className="card-title" style={{ flexWrap: 'wrap' }}>
          <span>Your Active Mode</span>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {MODE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`btn btn-sm ${mode === opt.id ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => onModeChange(opt.id)}
                >
                  <Icon size={15} />
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
        <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)' }}>
          Switch modes anytime—SpendSense tailors your splits, insights, and calculators to your life stage.
        </p>
      </div>

      {mode === 'student' && (
        <div>
          <div className="grid-3" style={{ marginBottom: '1.25rem' }}>
            <div className="card">
              <div className="kpi-label">Pocket Money / Needs-Wants-Savings</div>
              <div style={{ fontSize: '0.9rem', marginTop: '0.5rem' }}>
                <div>Needs: <strong>{formatINR(insights.split?.needs || 0)}</strong></div>
                <div>Wants: <strong>{formatINR(insights.split?.wants || 0)}</strong></div>
                <div>Savings: <strong style={{ color: '#059669' }}>{formatINR(insights.split?.savings || 0)}</strong></div>
              </div>
            </div>

            <div className="card">
              <div className="kpi-label">Mess / Canteen / Hostel</div>
              <div className="kpi-value">{formatINR(insights.messCanteenSpend || 0)}</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Tracked separately from eating out
              </div>
            </div>

            <div className="card">
              <div className="kpi-label">Weekend Spending Insight</div>
              <div className="kpi-value">{insights.weekendSharePct || 0}%</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Weekend: {formatINR(insights.weekendSpend || 0)} vs Weekday: {formatINR(insights.weekdaySpend || 0)}
              </div>
            </div>
          </div>

          <div className="grid-2" style={{ marginBottom: '1.25rem' }}>
            <div className="card">
              <h3 className="card-title">Separate Income Sources</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                {(insights.incomeSources || []).map((s) => (
                  <div
                    key={s.source}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      padding: '0.45rem 0.6rem',
                      background: 'var(--surface-muted)',
                      borderRadius: '8px',
                      fontSize: '0.88rem',
                    }}
                  >
                    <span>{s.source}</span>
                    <strong>{formatINR(s.amount)}</strong>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <h3 className="card-title">Quick Small Goals</h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: 0 }}>
                Add common student savings goals with one click:
              </p>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleCreateQuickGoal('New Laptop', 45000, 'Gadget / Laptop')}
                >
                  + Laptop (₹45,000)
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleCreateQuickGoal('Goa / Weekend Trip', 8000, 'Travel / Trip')}
                >
                  + College Trip (₹8,000)
                </button>
              </div>
            </div>
          </div>

          <div className="card">
            <h3 className="card-title">
              <span>
                <Trophy size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                7-Day Spending Challenges
              </span>
            </h3>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '0.9rem' }}>
              <input
                type="text"
                className="input"
                style={{ flex: 1, minWidth: '200px' }}
                placeholder="e.g., No food delivery for 7 days"
                value={challengeTitle}
                onChange={(e) => setChallengeTitle(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={savingChallenge}
                onClick={() => handleAddChallenge()}
              >
                <Plus size={14} /> Start 7-Day Challenge
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleAddChallenge('Under ₹200/day chai & snacks')}
              >
                Preset: ₹200/day Cap
              </button>
            </div>

            {challenges.length === 0 ? (
              <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', margin: 0 }}>
                No active challenges yet. Start one above!
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                {challenges.map((ch) => {
                  const pct = Math.round((ch.completedDays / ch.targetDays) * 100);
                  return (
                    <div
                      key={ch._id}
                      style={{
                        padding: '0.7rem',
                        borderRadius: '10px',
                        background: 'var(--surface-muted)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                        <strong>
                          {ch.title}{' '}
                          {ch.status === 'completed' && (
                            <CheckCircle2 size={14} color="#059669" style={{ verticalAlign: 'middle' }} />
                          )}
                        </strong>
                        <span className="badge badge-info">
                          {ch.completedDays}/{ch.targetDays} days
                        </span>
                      </div>
                      <div className="progress-track">
                        <div className="progress-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <div style={{ display: 'flex', gap: '0.45rem', marginTop: '0.4rem' }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleChallengeStep(ch._id, 1)}
                        >
                          +1 Day Done
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleChallengeStep(ch._id, -1)}
                        >
                          -1
                        </button>
                        <button
                          type="button"
                          className="btn btn-danger btn-sm"
                          style={{ marginLeft: 'auto' }}
                          onClick={() => handleDeleteChallenge(ch._id)}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {mode === 'first_job' && (
        <div>
          <div className="grid-2" style={{ marginBottom: '1.25rem' }}>
            <div className="card">
              <h3 className="card-title">Salary-Day 50 / 30 / 20 Split</h3>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: 0 }}>
                Based on avg monthly income of <strong>{formatINR(insights.avgMonthlyIncome || 0)}</strong>:
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.88rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.45rem 0.6rem', background: 'var(--surface-muted)', borderRadius: '8px' }}>
                  <span>Needs (Target 50%)</span>
                  <strong>{formatINR(insights.recommended503020?.needs || 0)} (Actual: {insights.actualPct?.needs || 0}%)</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.45rem 0.6rem', background: 'var(--surface-muted)', borderRadius: '8px' }}>
                  <span>Wants (Target 30%)</span>
                  <strong>{formatINR(insights.recommended503020?.wants || 0)} (Actual: {insights.actualPct?.wants || 0}%)</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '0.45rem 0.6rem', background: 'var(--surface-muted)', borderRadius: '8px' }}>
                  <span>Savings / SIP (Target 20%)</span>
                  <strong style={{ color: '#059669' }}>{formatINR(insights.recommended503020?.savings || 0)} (Actual: {insights.actualPct?.savings || 0}%)</strong>
                </div>
              </div>
            </div>

            <div className="card">
              <h3 className="card-title">Emergency Fund Plan</h3>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: 0 }}>
                Build your safety net in a liquid fund or sweep-in FD before high-risk investments:
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <div style={{ padding: '0.55rem 0.7rem', background: 'var(--surface-muted)', borderRadius: '8px' }}>
                  3-Month Starter Buffer: <strong>{formatINR(insights.emergencyPlan?.threeMonthTarget || 0)}</strong>
                </div>
                <div style={{ padding: '0.55rem 0.7rem', background: 'var(--surface-muted)', borderRadius: '8px' }}>
                  6-Month Full Buffer: <strong>{formatINR(insights.emergencyPlan?.sixMonthTarget || 0)}</strong>
                </div>
              </div>
            </div>
          </div>

          <div className="card">
            <h3 className="card-title">
              <span>
                <Calculator size={16} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                Simple SIP Calculator
              </span>
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem', marginBottom: '1rem' }}>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Monthly SIP (₹)</label>
                <input type="number" className="input" value={sipMonthly} min="500" onChange={(e) => setSipMonthly(Number(e.target.value) || 0)} />
              </div>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Expected Return (% p.a.)</label>
                <input type="number" className="input" value={sipRate} min="1" max="30" onChange={(e) => setSipRate(Number(e.target.value) || 0)} />
              </div>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Duration (Years)</label>
                <input type="number" className="input" value={sipYears} min="1" max="40" onChange={(e) => setSipYears(Number(e.target.value) || 1)} />
              </div>
            </div>
            <div className="grid-3">
              <div style={{ padding: '0.75rem', background: 'var(--surface-muted)', borderRadius: '8px' }}>
                <div className="kpi-label">Total Invested</div>
                <strong>{formatINR(sipInvested)}</strong>
              </div>
              <div style={{ padding: '0.75rem', background: 'var(--surface-muted)', borderRadius: '8px' }}>
                <div className="kpi-label">Est. Wealth Gained</div>
                <strong style={{ color: '#059669' }}>{formatINR(sipGain)}</strong>
              </div>
              <div style={{ padding: '0.75rem', background: 'var(--surface-muted)', borderRadius: '8px' }}>
                <div className="kpi-label">Projected Value</div>
                <strong style={{ color: '#4f46e5' }}>{formatINR(sipFutureValue)}</strong>
              </div>
            </div>
          </div>
        </div>
      )}

      {mode === 'freelancer' && (
        <div>
          <div className="grid-3" style={{ marginBottom: '1.25rem' }}>
            <div className="card">
              <div className="kpi-label">6-Month Avg Income</div>
              <div className="kpi-value">{formatINR(insights.sixMonthAvgIncome || 0)}</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Range: {formatINR(insights.minMonthlyIncome || 0)} – {formatINR(insights.maxMonthlyIncome || 0)}
              </div>
            </div>
            <div className="card">
              <div className="kpi-label">Auto Set-Aside Suggestion</div>
              <div className="kpi-value" style={{ color: '#4f46e5' }}>{insights.autoSetAsidePct || 20}%</div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                On latest payout ({formatINR(insights.latestCreditAmount || 0)}): park {formatINR(insights.recommendedSetAsideLatest || 0)}
              </div>
            </div>
            <div className="card">
              <div className="kpi-label">GST ₹20L Threshold Tracker</div>
              <div className="kpi-value">{insights.gstProgressPct || 0}%</div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${insights.gstProgressPct || 0}%` }} />
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                Projected annual: {formatINR(insights.projectedAnnualIncome || 0)} / ₹20,00,000
              </div>
            </div>
          </div>

          <div className="grid-2">
            <div className="card">
              <h3 className="card-title">Advance Tax Estimator (FY Schedule)</h3>
              <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: 0 }}>
                Estimated annual tax (44ADA 50% presumptive reference):{' '}
                <strong>{formatINR(insights.estimatedAnnualTax || 0)}</strong>
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                {(insights.advanceTaxSchedule || []).map((row) => (
                  <div
                    key={row.dueDate}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      padding: '0.45rem 0.6rem',
                      background: 'var(--surface-muted)',
                      borderRadius: '8px',
                      fontSize: '0.86rem',
                    }}
                  >
                    <span>
                      <strong>{row.dueDate}</strong> ({row.cumulativePct}% cumulative)
                    </span>
                    <strong>{formatINR(row.amount)}</strong>
                  </div>
                ))}
              </div>
            </div>

            <div className="card">
              <h3 className="card-title">GST &amp; Compliance Reminders</h3>
              <ul style={{ margin: 0, paddingLeft: '1.2rem', fontSize: '0.88rem', lineHeight: 1.7 }}>
                <li><strong>GST Registration:</strong> Mandatory once annual aggregate turnover crosses ₹20 lakh (₹10 lakh in special category states) or for inter-state supply.</li>
                <li><strong>GSTR-1:</strong> Due on the <strong>11th</strong> of every month (or 13th under QRMP).</li>
                <li><strong>GSTR-3B:</strong> Due on the <strong>20th</strong> of every month (or 22nd/24th under QRMP).</li>
              </ul>
            </div>
          </div>
        </div>
      )}

      <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '1rem', textAlign: 'center' }}>
        {t(lang, 'disclaimer')}
      </p>
    </div>
  );
}
