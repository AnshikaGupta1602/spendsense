import React, { useState } from 'react';
import { ShieldCheck, Lock, Mail, User, Sparkles } from 'lucide-react';
import { apiUrl, setToken } from '../utils/api.js';

const MODES = [
  {
    value: 'student',
    label: 'Student',
    desc: 'Pocket money, mess/canteen, hostel & 7-day challenges',
  },
  {
    value: 'first_job',
    label: 'First-Job',
    desc: 'Salary-day 50/30/20 split, emergency fund & SIP planner',
  },
  {
    value: 'freelancer',
    label: 'Freelancer',
    desc: 'Irregular income tracker, advance tax & GST reminders',
  },
];

export default function AuthPanel({ onAuthSuccess }) {
  const [isSignup, setIsSignup] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState('student');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = isSignup ? '/api/auth/signup' : '/api/auth/login';
      const body = isSignup
        ? { name, email, password, mode }
        : { email, password };

      const res = await fetch(apiUrl(endpoint), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Authentication failed.');
        return;
      }

      setToken(data.token);
      onAuthSuccess(data.user);
    } catch {
      setError('Could not reach SpendSense server. Make sure backend is running.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="app-shell" style={{ justifyContent: 'center', alignItems: 'center', padding: '2rem 1rem' }}>
      <div className="card" style={{ width: '100%', maxWidth: '460px' }}>
        <div className="brand" style={{ marginBottom: '1rem' }}>
          <div className="brand-icon">₹</div>
          <div>
            <h1>SpendSense</h1>
            <span>Personal Finance Companion for India</span>
          </div>
        </div>

        <div className="alert alert-info" style={{ marginBottom: '1.25rem', fontSize: '0.85rem' }}>
          <ShieldCheck size={18} style={{ flexShrink: 0 }} />
          <span>
            Privacy-first: Upload bank statement CSVs only. SpendSense{' '}
            <strong>never</strong> asks for bank logins, card numbers, CVV, PIN, OTP, or UPI PIN.
          </span>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem' }}>
          <button
            type="button"
            className={`btn ${!isSignup ? 'btn-primary' : 'btn-secondary'}`}
            style={{ flex: 1 }}
            onClick={() => {
              setIsSignup(false);
              setError('');
            }}
          >
            Log In
          </button>
          <button
            type="button"
            className={`btn ${isSignup ? 'btn-primary' : 'btn-secondary'}`}
            style={{ flex: 1 }}
            onClick={() => {
              setIsSignup(true);
              setError('');
            }}
          >
            Sign Up
          </button>
        </div>

        {error && (
          <div className="alert alert-danger" style={{ marginBottom: '1rem' }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          {isSignup && (
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.3rem' }}>
                <User size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                Name (optional)
              </label>
              <input
                type="text"
                className="input"
                placeholder="e.g., Aarav Sharma"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
          )}

          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.3rem' }}>
              <Mail size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              Email
            </label>
            <input
              type="email"
              className="input"
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.3rem' }}>
              <Lock size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
              Password
            </label>
            <input
              type="password"
              className="input"
              placeholder={isSignup ? 'At least 6 characters' : 'Your password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={6}
            />
          </div>

          {isSignup && (
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, marginBottom: '0.4rem' }}>
                <Sparkles size={14} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                Choose Your Mode (you can switch anytime)
              </label>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                {MODES.map((m) => (
                  <label
                    key={m.value}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '0.5rem',
                      padding: '0.55rem 0.7rem',
                      borderRadius: '8px',
                      border: mode === m.value ? '2px solid #2563eb' : '1px solid #e2e8f0',
                      cursor: 'pointer',
                      background: mode === m.value ? '#eff6ff' : 'transparent',
                    }}
                  >
                    <input
                      type="radio"
                      name="mode"
                      value={m.value}
                      checked={mode === m.value}
                      onChange={() => setMode(m.value)}
                      style={{ marginTop: '3px' }}
                    />
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{m.label}</div>
                      <div style={{ fontSize: '0.78rem', color: '#64748b' }}>{m.desc}</div>
                    </div>
                  </label>
                ))}
              </div>
            </div>
          )}

          <button type="submit" className="btn btn-primary" disabled={loading} style={{ marginTop: '0.4rem' }}>
            {loading ? 'Please wait...' : isSignup ? 'Create SpendSense Account' : 'Log In'}
          </button>
        </form>
      </div>
    </div>
  );
}
