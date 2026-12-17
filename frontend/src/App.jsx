import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Upload,
  BarChart3,
  Target,
  Lightbulb,
  Trash2,
  LogOut,
  Compass,
  Bell,
  Sun,
  Moon,
  Languages,
} from 'lucide-react';
import UploadPanel from './components/UploadPanel.jsx';
import DashboardPanel from './components/DashboardPanel.jsx';
import GoalsPanel from './components/GoalsPanel.jsx';
import TipsPanel from './components/TipsPanel.jsx';
import ModePanel from './components/ModePanel.jsx';
import RemindersPanel from './components/RemindersPanel.jsx';
import AuthPanel from './components/AuthPanel.jsx';
import { apiFetch, clearToken, getToken, setToken } from './utils/api.js';
import { t } from './utils/i18n.js';

export default function App() {
  const [user, setUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(true);
  const [activeTab, setActiveTab] = useState('upload');
  const [summary, setSummary] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [goals, setGoals] = useState([]);
  const [budgets, setBudgets] = useState([]);
  const [challenges, setChallenges] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [banner, setBanner] = useState('');

  const [lang, setLang] = useState(() => localStorage.getItem('spendsense_lang') || 'en');
  const [theme, setTheme] = useState(() => localStorage.getItem('spendsense_theme') || 'light');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('spendsense_theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('spendsense_lang', lang);
  }, [lang]);

  async function refreshAll(overrideMode) {
    try {
      const modeParam = overrideMode ? `?mode=${overrideMode}` : '';
      const [sumRes, txRes, goalRes, budgetRes, chRes, remRes] = await Promise.all([
        apiFetch(`/api/analytics/summary${modeParam}`),
        apiFetch('/api/transactions'),
        apiFetch('/api/goals'),
        apiFetch('/api/budgets'),
        apiFetch('/api/challenges'),
        apiFetch('/api/reminders'),
      ]);
      if (!sumRes.ok || !txRes.ok || !goalRes.ok) return;
      const [sumData, txData, goalData, budgetData, chData, remData] = await Promise.all([
        sumRes.json(),
        txRes.json(),
        goalRes.json(),
        budgetRes.ok ? budgetRes.json() : { budgets: [] },
        chRes.ok ? chRes.json() : { challenges: [] },
        remRes.ok ? remRes.json() : { reminders: [] },
      ]);
      setSummary(sumData);
      setTransactions(txData.transactions || []);
      setGoals(goalData.goals || []);
      setBudgets(budgetData.budgets || []);
      setChallenges(chData.challenges || []);
      setReminders(remData.reminders || []);
    } catch (err) {
      console.error('Failed to fetch data:', err);
    }
  }

  function handleLogout() {
    clearToken();
    setUser(null);
    setSummary(null);
    setTransactions([]);
    setGoals([]);
    setBudgets([]);
    setChallenges([]);
    setReminders([]);
  }

  useEffect(() => {
    const onUnauthorized = () => handleLogout();
    window.addEventListener('spendsense:unauthorized', onUnauthorized);

    async function checkSession() {
      const token = getToken();
      if (!token) {
        setAuthChecking(false);
        return;
      }
      try {
        const res = await apiFetch('/api/auth/me');
        if (res.ok) {
          const data = await res.json();
          setUser(data.user);
          if (data.user.language) setLang(data.user.language);
          if (data.user.theme) setTheme(data.user.theme);
          await refreshAll(data.user.mode);
        } else {
          clearToken();
        }
      } catch {
        clearToken();
      } finally {
        setAuthChecking(false);
      }
    }

    checkSession();
    return () => window.removeEventListener('spendsense:unauthorized', onUnauthorized);
  }, []);

  async function handleModeChange(newMode) {
    const res = await apiFetch('/api/auth/me', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode: newMode }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.token) setToken(data.token);
      setUser(data.user);
      await refreshAll(newMode);
    }
  }

  async function toggleLanguage() {
    const next = lang === 'en' ? 'hi' : 'en';
    setLang(next);
    if (user) {
      await apiFetch('/api/auth/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: next }),
      });
    }
  }

  async function toggleTheme() {
    const next = theme === 'light' ? 'dark' : 'light';
    setTheme(next);
    if (user) {
      await apiFetch('/api/auth/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme: next }),
      });
    }
  }

  async function handleDeleteAllData() {
    setDeleting(true);
    try {
      const res = await apiFetch('/api/privacy/all-data', { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        setBanner(
          `All data deleted (${data.removed.transactions} transactions, ${data.removed.goals} goals, ${data.removed.budgets || 0} budgets, ${data.removed.consentLogs} consent logs).`
        );
        setShowDeleteModal(false);
        await refreshAll();
        setActiveTab('upload');
      }
    } finally {
      setDeleting(false);
    }
  }

  if (authChecking) {
    return (
      <div className="app-shell" style={{ justifyContent: 'center', alignItems: 'center' }}>
        <p>Loading SpendSense...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthPanel
        onAuthSuccess={async (loggedInUser) => {
          setUser(loggedInUser);
          await refreshAll(loggedInUser.mode);
        }}
      />
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-icon">₹</div>
          <div>
            <h1>SpendSense</h1>
            <span>{t(lang, 'subtitle')}</span>
          </div>
        </div>

        <div className="topbar-actions">
          <span className="trust-pill">
            <ShieldCheck size={15} />
            {t(lang, 'trustPill')}
          </span>
          <span className="badge badge-info" title={user.email}>
            {user.name || user.email} ({user.mode})
          </span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={toggleLanguage} title="Switch Language">
            <Languages size={14} />
            {lang === 'en' ? 'हिं / EN' : 'EN / हिं'}
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={toggleTheme} title="Toggle Dark Mode">
            {theme === 'light' ? <Moon size={14} /> : <Sun size={14} />}
          </button>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => setShowDeleteModal(true)}
          >
            <Trash2 size={14} />
            {t(lang, 'deleteAll')}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleLogout}
          >
            <LogOut size={14} />
            {t(lang, 'logout')}
          </button>
        </div>
      </header>

      <nav className="nav-tabs">
        <button
          type="button"
          className={`nav-tab ${activeTab === 'upload' ? 'active' : ''}`}
          onClick={() => setActiveTab('upload')}
        >
          <Upload size={16} />
          {t(lang, 'tabs.upload')}
        </button>
        <button
          type="button"
          className={`nav-tab ${activeTab === 'dashboard' ? 'active' : ''}`}
          onClick={() => setActiveTab('dashboard')}
        >
          <BarChart3 size={16} />
          {t(lang, 'tabs.dashboard')}
          {summary?.transactionCount > 0 && (
            <span className="badge badge-info">{summary.transactionCount}</span>
          )}
        </button>
        <button
          type="button"
          className={`nav-tab ${activeTab === 'goals' ? 'active' : ''}`}
          onClick={() => setActiveTab('goals')}
        >
          <Target size={16} />
          {t(lang, 'tabs.budgetsGoals')}
          {goals.length > 0 && <span className="badge badge-info">{goals.length}</span>}
        </button>
        <button
          type="button"
          className={`nav-tab ${activeTab === 'mode' ? 'active' : ''}`}
          onClick={() => setActiveTab('mode')}
        >
          <Compass size={16} />
          {t(lang, 'tabs.mode')}
        </button>
        <button
          type="button"
          className={`nav-tab ${activeTab === 'tips' ? 'active' : ''}`}
          onClick={() => setActiveTab('tips')}
        >
          <Lightbulb size={16} />
          {t(lang, 'tabs.tipsChat')}
        </button>
        <button
          type="button"
          className={`nav-tab ${activeTab === 'reminders' ? 'active' : ''}`}
          onClick={() => setActiveTab('reminders')}
        >
          <Bell size={16} />
          {t(lang, 'tabs.reminders')}
          {reminders.length > 0 && <span className="badge badge-info">{reminders.length}</span>}
        </button>
      </nav>

      <main className="main-content">
        {banner && (
          <div className="alert alert-success" style={{ justifyContent: 'space-between' }}>
            <span>{banner}</span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setBanner('')}
            >
              Dismiss
            </button>
          </div>
        )}

        {activeTab === 'upload' && (
          <UploadPanel
            onUploadSuccess={async () => {
              await refreshAll(user.mode);
              setActiveTab('dashboard');
            }}
          />
        )}

        {activeTab === 'dashboard' && (
          <DashboardPanel
            summary={summary}
            transactions={transactions}
            onRefresh={() => refreshAll(user.mode)}
            onGoUpload={() => setActiveTab('upload')}
            lang={lang}
          />
        )}

        {activeTab === 'goals' && (
          <GoalsPanel
            goals={goals}
            budgets={budgets}
            summary={summary}
            onRefresh={() => refreshAll(user.mode)}
            lang={lang}
          />
        )}

        {activeTab === 'mode' && (
          <ModePanel
            user={user}
            summary={summary}
            challenges={challenges}
            onModeChange={handleModeChange}
            onRefresh={() => refreshAll(user.mode)}
            lang={lang}
          />
        )}

        {activeTab === 'tips' && (
          <TipsPanel defaultPersona={user.mode} lang={lang} />
        )}

        {activeTab === 'reminders' && (
          <RemindersPanel
            reminders={reminders}
            userEmail={user.email}
            onRefresh={() => refreshAll(user.mode)}
          />
        )}
      </main>

      {showDeleteModal && (
        <div className="modal-backdrop">
          <div className="modal">
            <h3 style={{ marginTop: 0 }}>Delete All My Data?</h3>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
              Under the DPDP Act 2023, this permanently erases all uploaded transactions, budgets, savings goals,
              challenges, reminders, and consent logs from SpendSense&apos;s database. This action cannot be undone.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem', marginTop: '1.25rem' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowDeleteModal(false)}
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={handleDeleteAllData}
                disabled={deleting}
              >
                {deleting ? 'Deleting...' : 'Yes, Erase Everything'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
