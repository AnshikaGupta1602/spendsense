import React, { useState } from 'react';
import { Bell, Mail, Plus, Trash2, Send } from 'lucide-react';
import { formatINR } from '../utils/sampleCsvs.js';
import { apiFetch } from '../utils/api.js';

export default function RemindersPanel({ reminders = [], userEmail = '', onRefresh }) {
  const [title, setTitle] = useState('');
  const [type, setType] = useState('bill');
  const [dueDate, setDueDate] = useState('');
  const [amount, setAmount] = useState('');
  const [email, setEmail] = useState(userEmail);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  async function handleCreate(e) {
    e.preventDefault();
    if (!title.trim() || !dueDate) return;
    setSaving(true);
    try {
      await apiFetch('/api/reminders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          type,
          dueDate,
          amount: Number(amount) || 0,
          email: email || userEmail,
        }),
      });
      setTitle('');
      setDueDate('');
      setAmount('');
      await onRefresh();
    } finally {
      setSaving(false);
    }
  }

  async function handleSendNow(id) {
    const res = await apiFetch(`/api/reminders/${id}/send`, { method: 'POST' });
    const data = await res.json();
    if (res.ok) {
      setStatusMsg(data.message);
      await onRefresh();
    }
  }

  async function handleDelete(id) {
    await apiFetch(`/api/reminders/${id}`, { method: 'DELETE' });
    await onRefresh();
  }

  return (
    <div>
      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <h2 className="card-title">
          <span>
            <Bell size={18} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Email Reminders (Bills, Goals &amp; Tax Dates)
          </span>
        </h2>

        <form
          onSubmit={handleCreate}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
            gap: '0.75rem',
            alignItems: 'end',
          }}
        >
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Reminder Title</label>
            <input
              type="text"
              className="input"
              placeholder="e.g., Advance Tax Q3 / Rent"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Type</label>
            <select className="input" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="bill">Bill Date</option>
              <option value="goal">Goal Deadline</option>
              <option value="tax">Tax / GST Date</option>
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Due Date</label>
            <input
              type="date"
              className="input"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              required
            />
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Amount (₹, optional)</label>
            <input
              type="number"
              className="input"
              placeholder="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              min="0"
            />
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Recipient Email</label>
            <input
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <Plus size={16} />
            {saving ? 'Adding...' : 'Add Reminder'}
          </button>
        </form>
      </div>

      {statusMsg && (
        <div className="alert alert-success" style={{ marginBottom: '1rem' }}>
          <Mail size={16} />
          <span>{statusMsg}</span>
        </div>
      )}

      <div className="card">
        <h3 className="card-title">Scheduled Reminders ({reminders.length})</h3>
        {reminders.length === 0 ? (
          <p style={{ color: 'var(--text-muted)', fontSize: '0.88rem', margin: 0 }}>
            No reminders scheduled yet. Add bill dates, goal deadlines, or advance tax dates above.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {reminders.map((r) => (
              <div
                key={r._id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.6rem',
                  padding: '0.7rem',
                  background: 'var(--surface-muted)',
                  borderRadius: '10px',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600 }}>
                    {r.title}{' '}
                    <span className="badge badge-info" style={{ textTransform: 'uppercase' }}>
                      {r.type}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    Due: {new Date(r.dueDate).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                    {r.amount > 0 ? ` • ${formatINR(r.amount)}` : ''} • {r.email}
                  </div>
                  {r.deliveryNote && (
                    <div style={{ fontSize: '0.76rem', color: '#059669', marginTop: '0.2rem' }}>
                      {r.deliveryNote}
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '0.45rem' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleSendNow(r._id)}
                  >
                    <Send size={13} /> Send Email Reminder
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => handleDelete(r._id)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
