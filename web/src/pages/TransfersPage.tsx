import { ArrowRightLeft, Search } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import { Product, Site } from '../types';

interface TransferLine {
  id: string;
  productVariantId: string;
  quantitySent: number;
  quantityReceived: number | null;
}

interface Transfer {
  id: string;
  transferNo?: string;
  status: string;
  fromSiteId: string;
  toSiteId: string;
  vehicleNo?: string | null;
  driverName?: string | null;
  lines: TransferLine[];
}

export function TransfersPage() {
  const [sites, setSites] = useState<Site[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [fromSiteId, setFromSiteId] = useState('');
  const [toSiteId, setToSiteId] = useState('');
  const [variantId, setVariantId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [vehicleNo, setVehicleNo] = useState('');
  const [driverName, setDriverName] = useState('');

  const [lookupId, setLookupId] = useState('');
  const [transfer, setTransfer] = useState<Transfer | null>(null);
  const [receiveQtys, setReceiveQtys] = useState<Record<string, number>>({});
  const [receiveReasons, setReceiveReasons] = useState<Record<string, string>>({});
  const [managerNote, setManagerNote] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<{ sites: Site[] }>('/organisation/sites'),
      apiFetch<{ items: Product[] }>('/products?limit=50'),
    ])
      .then(([sRes, pRes]) => {
        setSites(sRes.sites);
        setProducts(pRes.items);
        if (sRes.sites[0]) setFromSiteId(sRes.sites[0].id);
        if (sRes.sites[1]) setToSiteId(sRes.sites[1].id);
        const v = pRes.items.flatMap((p) => p.variants ?? [])[0];
        if (v) setVariantId(v.id);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load transfer options'));
  }, []);

  async function handleDispatch(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      const created = await apiFetch<Transfer>('/transfers', {
        method: 'POST',
        body: JSON.stringify({
          fromSiteId,
          toSiteId,
          vehicleNo: vehicleNo || undefined,
          driverName: driverName || undefined,
          lines: [{ productVariantId: variantId, quantity: Number(quantity) }],
        }),
      });
      setTransfer(created);
      setLookupId(created.id);
      const initial: Record<string, number> = {};
      for (const l of created.lines ?? []) initial[l.id] = l.quantitySent;
      setReceiveQtys(initial);
      setMessage(`Dispatched transfer ${created.transferNo ?? created.id} (ID: ${created.id})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to dispatch transfer');
    }
  }

  async function handleLookup(e: FormEvent) {
    e.preventDefault();
    if (!lookupId.trim()) return;
    setError(null);
    setMessage(null);
    try {
      const found = await apiFetch<Transfer>(`/transfers/${encodeURIComponent(lookupId.trim())}`);
      setTransfer(found);
      const initial: Record<string, number> = {};
      for (const l of found.lines ?? []) initial[l.id] = l.quantitySent;
      setReceiveQtys(initial);
    } catch (err) {
      setTransfer(null);
      setError(err instanceof Error ? err.message : 'Transfer not found');
    }
  }

  async function handleReceive(e: FormEvent) {
    e.preventDefault();
    if (!transfer) return;
    setError(null);
    setMessage(null);
    try {
      const updated = await apiFetch<Transfer>(`/transfers/${encodeURIComponent(transfer.id)}/receive`, {
        method: 'POST',
        body: JSON.stringify({
          managerNote: managerNote || undefined,
          lines: transfer.lines.map((l) => ({
            lineId: l.id,
            quantityReceived: Number(receiveQtys[l.id] ?? l.quantitySent),
            reason: receiveReasons[l.id] || undefined,
          })),
        }),
      });
      setTransfer(updated);
      setMessage(`Transfer ${updated.transferNo ?? updated.id} received.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to receive transfer');
    }
  }

  const allVariants = products.flatMap((p) =>
    (p.variants ?? []).map((v) => ({ id: v.id, label: `${p.name} — ${v.packLabel} (${v.sku})` })),
  );

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div className="card">
        <h1 style={{ margin: '0 0 4px 0', fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: 8 }}>
          <ArrowRightLeft size={22} color="var(--primary)" />
          Inter-Site Transfers (FEFO)
        </h1>
        <p style={{ margin: 0, color: 'var(--muted)', fontSize: '0.9rem' }}>
          Dispatch stock earliest-expiry-first (skipping expired/recalled batches) and receive at destination.
        </p>
      </div>

      {error && <div className="card" style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}>{error}</div>}
      {message && <div className="card" style={{ borderColor: 'var(--primary)', color: 'var(--primary)' }}>{message}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18 }}>
        <form className="card" onSubmit={handleDispatch} style={{ display: 'grid', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Dispatch Transfer</h2>
          <label>
            From Site
            <select className="input" value={fromSiteId} onChange={(e) => setFromSiteId(e.target.value)} required>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
              ))}
            </select>
          </label>
          <label>
            To Site
            <select className="input" value={toSiteId} onChange={(e) => setToSiteId(e.target.value)} required>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>{s.code} — {s.name}</option>
              ))}
            </select>
          </label>
          <label>
            Pack Variant
            <select className="input" value={variantId} onChange={(e) => setVariantId(e.target.value)} required>
              {allVariants.map((v) => (
                <option key={v.id} value={v.id}>{v.label}</option>
              ))}
            </select>
          </label>
          <label>
            Quantity (Base Units)
            <input className="input" type="number" min={1} value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} required />
          </label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <label>
              Vehicle No
              <input className="input" value={vehicleNo} onChange={(e) => setVehicleNo(e.target.value)} placeholder="MH-15-AB-1234" />
            </label>
            <label>
              Driver Name
              <input className="input" value={driverName} onChange={(e) => setDriverName(e.target.value)} placeholder="Optional" />
            </label>
          </div>
          <button type="submit" className="btn btn-primary">Dispatch Now</button>
        </form>

        <div className="card" style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
          <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Lookup &amp; Receive Transfer</h2>
          <form onSubmit={handleLookup} style={{ display: 'flex', gap: 8 }}>
            <input
              className="input"
              placeholder="Enter Transfer ID..."
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
            />
            <button type="submit" className="btn btn-secondary">
              <Search size={16} /> Find
            </button>
          </form>

          {transfer && (
            <form onSubmit={handleReceive} style={{ display: 'grid', gap: 10 }}>
              <div>
                <strong>{transfer.transferNo ?? transfer.id}</strong>{' '}
                <span className="badge badge-gray">{transfer.status}</span>
              </div>
              {transfer.lines.map((l) => (
                <div key={l.id} style={{ padding: 10, border: '1px solid var(--border)', borderRadius: 8, display: 'grid', gap: 6 }}>
                  <div style={{ fontSize: '0.9rem' }}>
                    Sent: <strong>{l.quantitySent}</strong>
                  </div>
                  <input
                    className="input"
                    type="number"
                    min={0}
                    value={receiveQtys[l.id] ?? l.quantitySent}
                    onChange={(e) => setReceiveQtys({ ...receiveQtys, [l.id]: Number(e.target.value) })}
                    disabled={transfer.status !== 'DISPATCHED'}
                  />
                  <input
                    className="input"
                    placeholder="Shortfall reason (if < sent)"
                    value={receiveReasons[l.id] ?? ''}
                    onChange={(e) => setReceiveReasons({ ...receiveReasons, [l.id]: e.target.value })}
                    disabled={transfer.status !== 'DISPATCHED'}
                  />
                </div>
              ))}
              {transfer.status === 'DISPATCHED' && (
                <>
                  <input
                    className="input"
                    placeholder="Manager note (required if shortfall > 2%)"
                    value={managerNote}
                    onChange={(e) => setManagerNote(e.target.value)}
                  />
                  <button type="submit" className="btn btn-primary">Confirm Receipt</button>
                </>
              )}
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
