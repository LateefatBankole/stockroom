import { ClipboardList } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Site } from '../types';

interface PendingCount {
  id: string;
  countNo?: string;
  siteId: string;
  status: string;
  createdAt: string;
}

const REASONS = ['DAMAGED', 'EXPIRED', 'MISCOUNT', 'FOUND', 'SAMPLE', 'OTHER'] as const;

export function CountsPage() {
  const { user } = useAuth();
  const [sites, setSites] = useState<Site[]>([]);
  const [siteId, setSiteId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [countedQty, setCountedQty] = useState(0);
  const [notes, setNotes] = useState('');

  const [pending, setPending] = useState<PendingCount[]>([]);
  const [reason, setReason] = useState<(typeof REASONS)[number]>('MISCOUNT');
  const [decisionNote, setDecisionNote] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canApprove =
    user?.role === 'ADMINISTRATOR' ||
    user?.role === 'WAREHOUSE_MANAGER' ||
    user?.role === 'STORE_MANAGER';

  async function loadPending() {
    if (!canApprove) return;
    try {
      const res = await apiFetch<{ counts?: PendingCount[] } | PendingCount[]>('/counts');
      setPending(Array.isArray(res) ? res : res.counts ?? []);
    } catch {
      // Non-approvers cannot list pending counts
    }
  }

  useEffect(() => {
    apiFetch<{ sites: Site[] }>('/organisation/sites')
      .then((res) => {
        setSites(res.sites);
        if (res.sites[0]) setSiteId(res.sites[0].id);
      })
      .catch(() => {});
    void loadPending();
  }, [canApprove]);

  async function handleSubmitCount(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      const res = await apiFetch<{ id: string; status: string }>('/counts', {
        method: 'POST',
        body: JSON.stringify({
          siteId,
          notes: notes || undefined,
          lines: [{ batchId: batchId.trim(), countedQty: Number(countedQty) }],
        }),
      });
      setMessage(`Blind count submitted (${res.id}) — Status: ${res.status}`);
      setBatchId('');
      setNotes('');
      await loadPending();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit count');
    }
  }

  async function handleApprove(id: string) {
    setError(null);
    setMessage(null);
    try {
      await apiFetch(`/counts/${encodeURIComponent(id)}/approve`, {
        method: 'POST',
        body: JSON.stringify({ reason, note: decisionNote || undefined }),
      });
      setMessage(`Count ${id} approved and adjustment posted.`);
      await loadPending();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to approve count');
    }
  }

  async function handleReject(id: string) {
    setError(null);
    setMessage(null);
    try {
      await apiFetch(`/counts/${encodeURIComponent(id)}/reject`, {
        method: 'POST',
        body: JSON.stringify({ note: decisionNote || 'Rejected during review' }),
      });
      setMessage(`Count ${id} rejected.`);
      await loadPending();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reject count');
    }
  }

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div className="card">
        <h1 style={{ margin: '0 0 4px 0', fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: 8 }}>
          <ClipboardList size={22} color="var(--primary)" />
          Blind Stock Counts &amp; Approvals
        </h1>
        <p style={{ margin: 0, color: 'var(--muted)', fontSize: '0.9rem' }}>
          Submit blind physical counts (system quantities hidden) and review variances by approval threshold.
        </p>
      </div>

      {error && <div className="card" style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}>{error}</div>}
      {message && <div className="card" style={{ borderColor: 'var(--primary)', color: 'var(--primary)' }}>{message}</div>}

      <form className="card" onSubmit={handleSubmitCount} style={{ display: 'grid', gap: 10, maxWidth: 540 }}>
        <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Submit Blind Count</h2>
        <label>
          Site
          <select className="input" value={siteId} onChange={(e) => setSiteId(e.target.value)} required>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
            ))}
          </select>
        </label>
        <label>
          Batch ID (copy from Stock tab)
          <input className="input" value={batchId} onChange={(e) => setBatchId(e.target.value)} placeholder="Batch ID" required />
        </label>
        <label>
          Counted Quantity (Base Units)
          <input className="input" type="number" min={0} value={countedQty} onChange={(e) => setCountedQty(Number(e.target.value))} required />
        </label>
        <label>
          Notes
          <input className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" />
        </label>
        <button type="submit" className="btn btn-primary">Submit Blind Count</button>
      </form>

      {canApprove && (
        <div className="card" style={{ display: 'grid', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Pending Count Approvals</h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <select className="input" value={reason} onChange={(e) => setReason(e.target.value as (typeof REASONS)[number])}>
              {REASONS.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            <input
              className="input"
              placeholder="Approval / rejection note"
              value={decisionNote}
              onChange={(e) => setDecisionNote(e.target.value)}
            />
          </div>

          {pending.length === 0 ? (
            <div style={{ color: 'var(--muted)' }}>No counts waiting for approval.</div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Count ID</th>
                  <th>Site</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pending.map((c) => (
                  <tr key={c.id}>
                    <td><code>{c.countNo ?? c.id}</code></td>
                    <td>{c.siteId}</td>
                    <td><span className="badge badge-gray">{c.status}</span></td>
                    <td style={{ display: 'flex', gap: 8 }}>
                      <button type="button" className="btn btn-primary" onClick={() => void handleApprove(c.id)}>
                        Approve
                      </button>
                      <button type="button" className="btn btn-secondary" onClick={() => void handleReject(c.id)}>
                        Reject
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
