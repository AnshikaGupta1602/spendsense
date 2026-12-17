import React, { useState } from 'react';
import { Upload, ShieldCheck, FileSpreadsheet, AlertTriangle, CheckCircle2, SlidersHorizontal } from 'lucide-react';
import { SAMPLE_CSVS } from '../utils/sampleCsvs.js';
import { apiFetch } from '../utils/api.js';

export default function UploadPanel({ onUploadSuccess }) {
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [mapping, setMapping] = useState({
    date: '',
    description: '',
    amount: '',
    type: '',
    debitAmount: '',
    creditAmount: '',
    balance: '',
  });
  const [amountMode, setAmountMode] = useState('single'); // 'single' or 'split'
  const [showMapper, setShowMapper] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  async function requestPreview(file) {
    setError('');
    setSuccessMsg('');
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await apiFetch('/api/transactions/preview', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Preview failed');

      setSelectedFile(file);
      setPreview(data);
      setMapping(data.suggestedMapping || {});
      const isSplit = Boolean(data.suggestedMapping?.debitAmount || data.suggestedMapping?.creditAmount);
      setAmountMode(isSplit ? 'split' : 'single');
      setShowMapper(data.detectedFormat === 'unknown');
    } catch (err) {
      setError(err.message);
      setPreview(null);
    } finally {
      setLoading(false);
    }
  }

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (file) requestPreview(file);
  }

  function handleSampleClick(key) {
    const sample = SAMPLE_CSVS[key];
    const file = new File([sample.content], sample.filename, { type: 'text/csv' });
    requestPreview(file);
  }

  async function handleConfirmUpload() {
    if (!consentAccepted) {
      setError('Please accept the DPDP Act privacy consent before importing.');
      return;
    }
    if (!selectedFile) return;

    setError('');
    setLoading(true);
    try {
      const activeMapping = { ...mapping };
      if (amountMode === 'single') {
        activeMapping.debitAmount = '';
        activeMapping.creditAmount = '';
      } else {
        activeMapping.amount = '';
        activeMapping.type = '';
      }

      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('consentAccepted', 'true');
      formData.append('bankFormat', preview?.detectedFormat || 'custom');
      formData.append('mapping', JSON.stringify(activeMapping));

      const res = await apiFetch('/api/transactions/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');

      setSuccessMsg(
        `Imported ${data.insertedCount} transactions` +
          (data.unclearCount > 0 ? ` (${data.unclearCount} unclear entries flagged for AI review).` : '.')
      );
      setPreview(null);
      setSelectedFile(null);
      onUploadSuccess?.(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="consent-box">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, color: '#0f766e' }}>
          <ShieldCheck size={20} />
          Privacy &amp; DPDP Act 2023 Consent
        </div>
        <p style={{ margin: '0.45rem 0', fontSize: '0.88rem', color: '#134e4a' }}>
          SpendSense only reads your uploaded transaction history CSV. We <strong>never</strong> ask for bank login
          credentials, card numbers, CVV, PIN, OTP, or UPI PIN. Any account holder name, address, or full account
          number in your CSV is automatically dropped before storage (at most the last 4 digits are kept). You can
          erase all data anytime with one click.
        </p>
        <label className="consent-checkbox">
          <input
            type="checkbox"
            checked={consentAccepted}
            onChange={(e) => setConsentAccepted(e.target.checked)}
          />
          <span>
            I consent under the Digital Personal Data Protection (DPDP) Act to SpendSense processing my anonymized
            transaction history for reports, goals, and tips.
          </span>
        </label>
      </div>

      {error && (
        <div className="alert alert-error">
          <AlertTriangle size={18} />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="alert alert-success">
          <CheckCircle2 size={18} />
          <span>{successMsg}</span>
        </div>
      )}

      <div className="card" style={{ marginBottom: '1.25rem' }}>
        <h2 className="card-title">
          <span>Upload Bank Statement CSV</span>
          <span className="badge badge-info">Supports HDFC, SBI, Standard &amp; Custom CSV</span>
        </h2>

        <div className="dropzone">
          <Upload size={32} color="#0f766e" style={{ marginBottom: '0.5rem' }} />
          <p style={{ margin: '0 0 0.75rem 0', fontWeight: 600 }}>
            Select a bank statement CSV file (Date, Description, Amount, Type Debit/Credit, optional Balance)
          </p>
          <input
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileChange}
            disabled={loading}
          />
        </div>

        <div style={{ marginTop: '1rem' }}>
          <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
            Or try a built-in Indian bank statement sample:
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {Object.entries(SAMPLE_CSVS).map(([key, sample]) => (
              <button
                key={key}
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => handleSampleClick(key)}
                disabled={loading}
              >
                <FileSpreadsheet size={15} />
                {sample.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {preview && (
        <div className="card">
          <div className="card-title">
            <div>
              <span>Preview: {selectedFile?.name}</span>
              <div style={{ fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                Detected: <strong>{preview.formatLabel}</strong> • {preview.totalRows} rows
                {preview.accountLast4 ? ` • Account ending ****${preview.accountLast4}` : ''}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setShowMapper((s) => !s)}
            >
              <SlidersHorizontal size={15} />
              {showMapper ? 'Hide Column Mapper' : 'Map Columns'}
            </button>
          </div>

          {preview.droppedPiiColumns?.length > 0 && (
            <div className="alert alert-success" style={{ marginBottom: '1rem' }}>
              <ShieldCheck size={16} />
              <span>
                PII Protection: Automatically dropped sensitive columns ({preview.droppedPiiColumns.join(', ')}).
              </span>
            </div>
          )}

          {showMapper && (
            <div style={{ background: 'var(--surface-muted)', padding: '1rem', borderRadius: '8px', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <strong style={{ fontSize: '0.9rem' }}>Map CSV Columns to SpendSense Fields</strong>
                <div style={{ display: 'flex', gap: '0.5rem', fontSize: '0.82rem' }}>
                  <label>
                    <input
                      type="radio"
                      name="amountMode"
                      checked={amountMode === 'single'}
                      onChange={() => setAmountMode('single')}
                    />{' '}
                    Single Amount + Type
                  </label>
                  <label>
                    <input
                      type="radio"
                      name="amountMode"
                      checked={amountMode === 'split'}
                      onChange={() => setAmountMode('split')}
                    />{' '}
                    Separate Debit &amp; Credit
                  </label>
                </div>
              </div>

              <div className="form-row">
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Date *</label>
                  <select
                    value={mapping.date || ''}
                    onChange={(e) => setMapping({ ...mapping, date: e.target.value })}
                  >
                    <option value="">-- Select column --</option>
                    {preview.headers.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Description *</label>
                  <select
                    value={mapping.description || ''}
                    onChange={(e) => setMapping({ ...mapping, description: e.target.value })}
                  >
                    <option value="">-- Select column --</option>
                    {preview.headers.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </div>

                {amountMode === 'single' ? (
                  <>
                    <div>
                      <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Amount *</label>
                      <select
                        value={mapping.amount || ''}
                        onChange={(e) => setMapping({ ...mapping, amount: e.target.value })}
                      >
                        <option value="">-- Select column --</option>
                        {preview.headers.map((h) => (
                          <option key={h} value={h}>{h}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Type (Debit/Credit)</label>
                      <select
                        value={mapping.type || ''}
                        onChange={(e) => setMapping({ ...mapping, type: e.target.value })}
                      >
                        <option value="">-- Optional (infer from +/-) --</option>
                        {preview.headers.map((h) => (
                          <option key={h} value={h}>{h}</option>
                        ))}
                      </select>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Debit / Withdrawal *</label>
                      <select
                        value={mapping.debitAmount || ''}
                        onChange={(e) => setMapping({ ...mapping, debitAmount: e.target.value })}
                      >
                        <option value="">-- Select column --</option>
                        {preview.headers.map((h) => (
                          <option key={h} value={h}>{h}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Credit / Deposit *</label>
                      <select
                        value={mapping.creditAmount || ''}
                        onChange={(e) => setMapping({ ...mapping, creditAmount: e.target.value })}
                      >
                        <option value="">-- Select column --</option>
                        {preview.headers.map((h) => (
                          <option key={h} value={h}>{h}</option>
                        ))}
                      </select>
                    </div>
                  </>
                )}

                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Balance (Optional)</label>
                  <select
                    value={mapping.balance || ''}
                    onChange={(e) => setMapping({ ...mapping, balance: e.target.value })}
                  >
                    <option value="">-- None --</option>
                    {preview.headers.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          <div className="table-wrap" style={{ marginBottom: '1rem' }}>
            <table>
              <thead>
                <tr>
                  {preview.headers.map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.sampleRows.map((row, idx) => (
                  <tr key={idx}>
                    {preview.headers.map((h) => (
                      <td key={h}>{row[h] || '—'}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setPreview(null);
                setSelectedFile(null);
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!consentAccepted || loading}
              onClick={handleConfirmUpload}
            >
              {loading ? 'Importing...' : `Import ${preview.totalRows} Transactions`}
            </button>
          </div>
          {!consentAccepted && (
            <div style={{ textAlign: 'right', fontSize: '0.78rem', color: 'var(--danger)', marginTop: '0.4rem' }}>
              Check the DPDP Act consent box above to enable import.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
