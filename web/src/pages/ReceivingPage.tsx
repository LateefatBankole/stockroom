import { ClipboardCheck, Plus } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import { Product, Site } from '../types';

interface Supplier {
  id: string;
  code: string;
  name: string;
}

interface PurchaseOrderLine {
  id: string;
  productVariantId: string;
  orderedQty: number;
  receivedQty: number;
  openQty: number;
  productVariant?: { sku: string; packLabel: string; product?: { name: string } };
}

interface PurchaseOrder {
  id: string;
  poNumber: string;
  status: string;
  supplier?: { name: string };
  site?: { code: string; name: string };
  lines: PurchaseOrderLine[];
}

export function ReceivingPage() {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [pos, setPos] = useState<PurchaseOrder[]>([]);
  const [sites, setSites] = useState<Site[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Create PO form
  const [supplierId, setSupplierId] = useState('');
  const [siteId, setSiteId] = useState('');
  const [variantId, setVariantId] = useState('');
  const [orderedQty, setOrderedQty] = useState(10);

  // Receive form
  const [selectedPoId, setSelectedPoId] = useState('');
  const [selectedPoLineId, setSelectedPoLineId] = useState('');
  const [qtyReceived, setQtyReceived] = useState(1);
  const [batchNo, setBatchNo] = useState('');
  const [expiryDate, setExpiryDate] = useState('2027-12');
  const [invoiceNo, setInvoiceNo] = useState('');

  async function loadAll() {
    setLoading(true);
    try {
      const [supRes, poRes, siteRes, prodRes] = await Promise.all([
        apiFetch<{ suppliers?: Supplier[] } | Supplier[]>('/suppliers'),
        apiFetch<{ purchaseOrders?: PurchaseOrder[] } | PurchaseOrder[]>('/purchase-orders'),
        apiFetch<{ sites: Site[] }>('/organisation/sites'),
        apiFetch<{ items: Product[] }>('/products?limit=50'),
      ]);
      const supList = Array.isArray(supRes) ? supRes : supRes.suppliers ?? [];
      const poList = Array.isArray(poRes) ? poRes : poRes.purchaseOrders ?? [];
      setSuppliers(supList);
      setPos(poList);
      setSites(siteRes.sites);
      setProducts(prodRes.items);
      if (!supplierId && supList[0]) setSupplierId(supList[0].id);
      if (!siteId && siteRes.sites[0]) setSiteId(siteRes.sites[0].id);
      const firstVar = prodRes.items.flatMap((p) => p.variants ?? [])[0];
      if (!variantId && firstVar) setVariantId(firstVar.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load receiving data');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function handleCreatePo(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      const created = await apiFetch<PurchaseOrder>('/purchase-orders', {
        method: 'POST',
        body: JSON.stringify({
          supplierId,
          siteId,
          lines: [{ productVariantId: variantId, orderedQty: Number(orderedQty) }],
        }),
      });
      setMessage(`Created PO ${created.poNumber}`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create PO');
    }
  }

  async function handleReceive(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      await apiFetch('/receipts', {
        method: 'POST',
        body: JSON.stringify({
          purchaseOrderId: selectedPoId,
          supplierInvoiceNo: invoiceNo || undefined,
          lines: [
            {
              purchaseOrderLineId: selectedPoLineId,
              quantityReceived: Number(qtyReceived),
              batchNo,
              expiryDate,
            },
          ],
        }),
      });
      setMessage('Receipt posted to stock ledger.');
      setBatchNo('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to receive against PO');
    }
  }

  const allVariants = products.flatMap((p) =>
    (p.variants ?? []).map((v) => ({ id: v.id, label: `${p.name} — ${v.packLabel} (${v.sku})` })),
  );
  const activePo = pos.find((p) => p.id === selectedPoId);

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div className="card">
        <h1 style={{ margin: '0 0 4px 0', fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: 8 }}>
          <ClipboardCheck size={22} color="var(--primary)" />
          Receiving &amp; Purchase Orders
        </h1>
        <p style={{ margin: 0, color: 'var(--muted)', fontSize: '0.9rem' }}>
          Create Purchase Orders and post partial or full batch receipts into the immutable ledger.
        </p>
      </div>

      {error && <div className="card" style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}>{error}</div>}
      {message && <div className="card" style={{ borderColor: 'var(--primary)', color: 'var(--primary)' }}>{message}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 18 }}>
        <form className="card" onSubmit={handleCreatePo} style={{ display: 'grid', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Plus size={18} /> New Purchase Order
          </h2>
          <label>
            Supplier
            <select className="input" value={supplierId} onChange={(e) => setSupplierId(e.target.value)} required>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
              ))}
            </select>
          </label>
          <label>
            Receiving Site
            <select className="input" value={siteId} onChange={(e) => setSiteId(e.target.value)} required>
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
            Ordered Packs
            <input className="input" type="number" min={1} value={orderedQty} onChange={(e) => setOrderedQty(Number(e.target.value))} required />
          </label>
          <button type="submit" className="btn btn-primary">Create PO</button>
        </form>

        <form className="card" onSubmit={handleReceive} style={{ display: 'grid', gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Receive Against PO</h2>
          <label>
            Purchase Order
            <select
              className="input"
              value={selectedPoId}
              onChange={(e) => {
                setSelectedPoId(e.target.value);
                const po = pos.find((x) => x.id === e.target.value);
                setSelectedPoLineId(po?.lines?.[0]?.id ?? '');
              }}
              required
            >
              <option value="">-- Select PO --</option>
              {pos.filter((p) => p.status !== 'RECEIVED').map((p) => (
                <option key={p.id} value={p.id}>{p.poNumber} ({p.status})</option>
              ))}
            </select>
          </label>
          {activePo && (
            <label>
              PO Line
              <select className="input" value={selectedPoLineId} onChange={(e) => setSelectedPoLineId(e.target.value)} required>
                {activePo.lines.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.productVariant?.product?.name ?? l.productVariantId} — Open: {l.openQty}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <label>
              Qty Received (Packs)
              <input className="input" type="number" min={1} value={qtyReceived} onChange={(e) => setQtyReceived(Number(e.target.value))} required />
            </label>
            <label>
              Batch No
              <input className="input" value={batchNo} onChange={(e) => setBatchNo(e.target.value)} placeholder="BATCH-01" required />
            </label>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <label>
              Expiry (YYYY-MM or YYYY-MM-DD)
              <input className="input" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} required />
            </label>
            <label>
              Supplier Invoice #
              <input className="input" value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} placeholder="Optional" />
            </label>
          </div>
          <button type="submit" className="btn btn-primary" disabled={!selectedPoId || !selectedPoLineId}>
            Post Receipt
          </button>
        </form>
      </div>

      <div className="card">
        <h2 style={{ margin: '0 0 12px 0', fontSize: '1.05rem' }}>Purchase Orders</h2>
        {loading ? (
          <div style={{ color: 'var(--muted)' }}>Loading purchase orders...</div>
        ) : pos.length === 0 ? (
          <div style={{ color: 'var(--muted)' }}>No purchase orders yet.</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>PO #</th>
                <th>Supplier</th>
                <th>Site</th>
                <th>Status</th>
                <th>Lines</th>
              </tr>
            </thead>
            <tbody>
              {pos.map((po) => (
                <tr key={po.id}>
                  <td><strong>{po.poNumber}</strong></td>
                  <td>{po.supplier?.name ?? '—'}</td>
                  <td>{po.site?.code ?? '—'}</td>
                  <td><span className="badge badge-gray">{po.status}</span></td>
                  <td>{po.lines.map((l) => `${l.receivedQty}/${l.orderedQty}`).join(', ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
