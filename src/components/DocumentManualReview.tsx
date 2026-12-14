import { useState } from 'react';
import { FileCheck2, Plus, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { Button } from './ui';
import './document-manual-review.css';

type Extraction = {
  id: string;
  provider: string;
  status: string;
  fields: Record<string, string>;
  confidence: number | null;
  uncertainties: string[];
  provenance: Record<string, unknown>;
  confirmed_at: string | null;
};

export function DocumentManualReview({ documentId }: { documentId: string }) {
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState(false);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [extraction, setExtraction] = useState<Extraction | null>(null);
  const [newFieldName, setNewFieldName] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  async function toggleReview() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    setError('');
    if (loaded) return;
    setLoading(true);
    try {
      const result = await api<{ extractions: Extraction[] }>(`/documents/${documentId}`);
      const latest = result.extractions[0] ?? null;
      setExtraction(latest);
      setFields(latest?.fields ?? {});
      setLoaded(true);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load document review.');
    } finally {
      setLoading(false);
    }
  }

  async function startReview() {
    if (!consent) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api<{ extraction: Extraction; message: string }>(`/documents/${documentId}/extractions`, {
        method: 'POST',
        body: JSON.stringify({ consent: true }),
      });
      setExtraction(result.extraction);
      setFields(result.extraction.fields ?? {});
      setConsent(false);
      setNotice(result.message);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not start manual review.');
    } finally {
      setBusy(false);
    }
  }

  async function saveReview(confirm: boolean) {
    if (!extraction) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const result = await api<{ extraction: Extraction }>(`/documents/${documentId}/extractions/${extraction.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ fields, confirm }),
      });
      setExtraction(result.extraction);
      setFields(result.extraction.fields ?? {});
      setNotice(confirm ? 'Your manual review was recorded. This does not verify the document or its contents.' : 'Your note was saved without a review confirmation.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save manual review.');
    } finally {
      setBusy(false);
    }
  }

  function addField() {
    const key = newFieldName.trim().toLowerCase().replace(/[^a-z0-9_-]+/g, '_').slice(0, 60);
    if (!key) return;
    setFields(current => ({ ...current, [key]: current[key] ?? '' }));
    setNewFieldName('');
  }

  return (
    <section className="document-manual-review" aria-label="Private manual document review">
      <Button variant="secondary" onClick={() => void toggleReview()} disabled={loading}>
        <FileCheck2 size={14} aria-hidden="true" /> {loading ? 'Loading review…' : open ? 'Close review' : 'Review evidence'}
      </Button>
      {open && <div className="document-manual-review-panel">
        {error && <p className="document-review-message is-error" role="alert">{error}</p>}
        {notice && <p className="document-review-message" role="status">{notice}</p>}
        {!extraction && <>
          <p>This creates a private manual review record. No OCR or external AI processes the file in this build.</p>
          <label className="document-review-consent">
            <input type="checkbox" checked={consent} onChange={event => setConsent(event.target.checked)} />
            <span>I consent to creating a manual review record for this document.</span>
          </label>
          <Button onClick={() => void startReview()} disabled={!consent || busy}>{busy ? 'Starting…' : 'Start manual review'}</Button>
        </>}
        {extraction && <>
          <div className="document-review-status"><ShieldCheck size={15} aria-hidden="true" /><span>Record status: <strong>{extraction.status.replaceAll('_', ' ')}</strong></span></div>
          {extraction.status === 'revoked' && <p className="document-review-message is-error">This record is marked revoked. Its saved values are not cleared by the current API; delete the document to remove the record and its linked data.</p>}
          <p className="document-review-boundary">Values are entered by you. “Reviewed” records your action only; it is not document authentication or independent verification.</p>
          {extraction.uncertainties.length > 0 && <ul className="document-review-uncertainties">{extraction.uncertainties.map(item => <li key={item}>{item}</li>)}</ul>}
          {extraction.status !== 'revoked' && <div className="document-review-fields">
            {Object.entries(fields).map(([key, value]) => (
              <label className="field" key={key}>
                <span>{key.replaceAll('_', ' ')}</span>
                <textarea maxLength={500} rows={2} value={value} onChange={event => setFields(current => ({ ...current, [key]: event.target.value }))} />
              </label>
            ))}
          </div>}
          {extraction.status !== 'revoked' && <div className="document-review-add-field">
            <label className="field"><span>Add a review field</span><input value={newFieldName} maxLength={60} onChange={event => setNewFieldName(event.target.value)} placeholder="For example: document type" /></label>
            <Button variant="secondary" onClick={addField} disabled={!newFieldName.trim()}><Plus size={13} aria-hidden="true" /> Add field</Button>
          </div>}
          {extraction.status !== 'revoked' && <p className="document-review-boundary">Each field is private to your account and limited to 500 characters.</p>}
          {extraction.status !== 'revoked' && <div className="document-review-actions">
            <Button variant="secondary" onClick={() => void saveReview(false)} disabled={busy || !Object.values(fields).some(value => value.trim())}>Save as unreviewed</Button>
            <Button onClick={() => void saveReview(true)} disabled={busy || extraction.status === 'revoked' || !Object.values(fields).some(value => value.trim())}>I reviewed these fields</Button>
          </div>}
          {extraction.status !== 'revoked' && extraction.confirmed_at && <small>Marked reviewed by you on {new Date(extraction.confirmed_at).toLocaleString()}. Authenticity remains unverified.</small>}
        </>}
      </div>}
    </section>
  );
}
