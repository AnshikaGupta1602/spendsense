import React, { useEffect, useState } from 'react';
import { Lightbulb, RefreshCw, MessageCircle, Send } from 'lucide-react';
import { apiFetch } from '../utils/api.js';
import { t } from '../utils/i18n.js';

const PERSONAS = [
  { id: 'student', label: 'Indian Student' },
  { id: 'first_job', label: 'First-Job Professional' },
  { id: 'freelancer', label: 'Freelancer' },
];

const QUICK_QUESTIONS = [
  'How much did I spend on Food?',
  'How much did I spend on Food last month?',
  'What are my recurring subscriptions?',
  'Where did I spend the most?',
  'How much did I save?',
];

export default function TipsPanel({ defaultPersona = 'student', lang = 'en' }) {
  const [persona, setPersona] = useState(defaultPersona);
  const [cadence, setCadence] = useState('monthly');
  const [tips, setTips] = useState([]);
  const [provider, setProvider] = useState('');
  const [loading, setLoading] = useState(false);

  const [question, setQuestion] = useState('');
  const [chatHistory, setChatHistory] = useState([]);
  const [asking, setAsking] = useState(false);

  async function loadTips(selectedPersona) {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/analytics/tips?persona=${selectedPersona}&cadence=${cadence}`);
      const data = await res.json();
      setTips(data.tips || []);
      setProvider(data.provider || '');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPersona(defaultPersona);
  }, [defaultPersona]);

  useEffect(() => {
    loadTips(persona);
  }, [persona, cadence]);

  async function handleAsk(qText) {
    const q = (qText || question).trim();
    if (!q) return;
    setAsking(true);
    if (!qText) setQuestion('');
    try {
      const res = await apiFetch('/api/analytics/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q }),
      });
      const data = await res.json();
      setChatHistory((prev) => [
        ...prev,
        { role: 'user', text: q },
        { role: 'assistant', text: data.answer || data.error || 'No response.' },
      ]);
    } finally {
      setAsking(false);
    }
  }

  return (
    <div>
      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <div className="card-title" style={{ flexWrap: 'wrap' }}>
          <span>
            <Lightbulb size={18} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            3 Plain-Language Money Tips
          </span>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`btn btn-sm ${cadence === 'weekly' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setCadence('weekly')}
            >
              Weekly
            </button>
            <button
              type="button"
              className={`btn btn-sm ${cadence === 'monthly' ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setCadence('monthly')}
            >
              Monthly
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => loadTips(persona)}
              disabled={loading}
            >
              <RefreshCw size={14} />
              Refresh
            </button>
          </div>
        </div>

        <p style={{ fontSize: '0.88rem', color: 'var(--text-muted)', marginTop: 0 }}>
          Only aggregated numbers (never raw transactions or PII) are shared with the AI ({provider || 'local'}).
        </p>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
          {PERSONAS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`btn btn-sm ${persona === p.id ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => setPersona(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="grid-3">
          {tips.slice(0, 3).map((tip, idx) => (
            <div
              key={idx}
              style={{
                padding: '0.9rem',
                borderRadius: '10px',
                background: 'var(--surface-muted)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
                <strong style={{ fontSize: '0.92rem' }}>{tip.title}</strong>
                <span className="badge badge-info">{tip.impact}</span>
              </div>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', margin: 0 }}>
                {tip.detail}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Chat with your money */}
      <div className="card">
        <h3 className="card-title">
          <span>
            <MessageCircle size={17} style={{ verticalAlign: 'middle', marginRight: 6 }} />
            Chat With Your Money
          </span>
        </h3>

        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginBottom: '0.85rem' }}>
          {QUICK_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => handleAsk(q)}
              disabled={asking}
            >
              {q}
            </button>
          ))}
        </div>

        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '0.6rem',
            maxHeight: '260px',
            overflowY: 'auto',
            marginBottom: '0.85rem',
          }}
        >
          {chatHistory.length === 0 ? (
            <p style={{ fontSize: '0.86rem', color: 'var(--text-muted)', margin: 0 }}>
              Ask anything about your uploaded statements—e.g. &ldquo;How much did I spend on Food last month?&rdquo;
            </p>
          ) : (
            chatHistory.map((msg, i) => (
              <div
                key={i}
                style={{
                  alignSelf: msg.role === 'user' ? 'flex-end' : 'flex-start',
                  background: msg.role === 'user' ? 'var(--primary)' : 'var(--surface-muted)',
                  color: msg.role === 'user' ? '#ffffff' : 'var(--text)',
                  padding: '0.55rem 0.8rem',
                  borderRadius: '10px',
                  maxWidth: '85%',
                  fontSize: '0.88rem',
                }}
              >
                {msg.text}
              </div>
            ))
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk();
          }}
          style={{ display: 'flex', gap: '0.5rem' }}
        >
          <input
            type="text"
            className="input"
            placeholder="Ask a question about your money..."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            disabled={asking}
          />
          <button type="submit" className="btn btn-primary" disabled={asking || !question.trim()}>
            <Send size={15} />
            {asking ? '...' : 'Ask'}
          </button>
        </form>
      </div>

      <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: '1rem', textAlign: 'center' }}>
        {t(lang, 'disclaimer')}
      </p>
    </div>
  );
}
