import { Boxes, Radio, Search, Truck } from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { apiFetch, getAuthToken } from '../api/client';
import { Product } from '../types';

interface StockRow {
  siteId: string;
  siteCode: string;
  siteName: string;
  batchId: string;
  batchNo: string;
  expiryDate: string;
  productVariantId: string;
  onHand: number;
}

interface InTransitRow {
  transferId: string;
  fromSiteId: string;
  toSiteId: string;
  quantity: number;
  batchNo?: string;
}

export function StockPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [stock, setStock] = useState<StockRow[]>([]);
  const [inTransit, setInTransit] = useState<InTransitRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [liveConnected, setLiveConnected] = useState(false);

  const fetchStock = useCallback(async (productId: string) => {
    if (!productId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ stock: StockRow[]; inTransit: InTransitRow[] }>(
        `/stock?productId=${encodeURIComponent(productId)}`,
      );
      setStock(res.stock ?? []);
      setInTransit(res.inTransit ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load stock');
    } finally {
      setLoading(false);
    }
  }, []);

  async function loadProducts(q = '') {
    try {
      const res = await apiFetch<{ items: Product[] }>(
        `/products?search=${encodeURIComponent(q)}&limit=50`,
      );
      setProducts(res.items);
      if (!selectedProductId && res.items.length > 0) {
        setSelectedProductId(res.items[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load items');
    }
  }

  useEffect(() => {
    void loadProducts();
  }, []);

  useEffect(() => {
    if (!selectedProductId) return;
    void fetchStock(selectedProductId);
  }, [selectedProductId, fetchStock]);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;

    const apiBase = import.meta.env.VITE_API_BASE as string | undefined;
    const socketUrl = apiBase ? apiBase.replace(/\/api\/v1\/?$/, '') : window.location.origin;

    const socket = io(socketUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    socket.on('connect', () => setLiveConnected(true));
    socket.on('disconnect', () => setLiveConnected(false));
    socket.on('stock:updated', () => {
      if (selectedProductId) {
        void fetchStock(selectedProductId);
      }
    });

    return () => {
      socket.disconnect();
      setLiveConnected(false);
    };
  }, [selectedProductId, fetchStock]);

  function onSearch(e: FormEvent) {
    e.preventDefault();
    void loadProducts(search);
  }

  const selectedProduct = products.find((p) => p.id === selectedProductId);

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div>
            <h1 style={{ margin: '0 0 4px 0', fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Boxes size={22} color="var(--primary)" />
              Stock &amp; Ledger On-Hand
              <span className={`badge ${liveConnected ? 'badge-green' : 'badge-gray'}`} style={{ fontSize: '0.75rem' }}>
                <Radio size={12} style={{ marginRight: 4 }} />
                {liveConnected ? 'Live' : 'Connecting'}
              </span>
            </h1>
            <p style={{ margin: 0, color: 'var(--muted)', fontSize: '0.9rem' }}>
              Live batch balances per site (earliest expiry first) plus in-transit van stock.
            </p>
          </div>
          <form onSubmit={onSearch} style={{ display: 'flex', gap: 8 }}>
            <input
              className="input"
              placeholder="Filter items..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button type="submit" className="btn btn-secondary">
              <Search size={16} /> Search
            </button>
          </form>
        </div>

        <div style={{ marginTop: 14 }}>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: 6 }}>Select Product</label>
          <select
            className="input"
            value={selectedProductId}
            onChange={(e) => setSelectedProductId(e.target.value)}
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.baseUnit})
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="card" style={{ borderColor: 'var(--danger)', color: 'var(--danger)' }}>
          {error}
        </div>
      )}

      <div className="card">
        <h2 style={{ margin: '0 0 12px 0', fontSize: '1.05rem' }}>
          On-Hand Batches {selectedProduct ? `— ${selectedProduct.name}` : ''}
        </h2>
        {loading ? (
          <div style={{ color: 'var(--muted)' }}>Loading stock...</div>
        ) : stock.length === 0 ? (
          <div style={{ color: 'var(--muted)' }}>No on-hand stock recorded for this item.</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Site</th>
                <th>Batch No</th>
                <th>Batch ID</th>
                <th>Expiry Date</th>
                <th>On Hand ({selectedProduct?.baseUnit ?? 'units'})</th>
              </tr>
            </thead>
            <tbody>
              {stock.map((row) => (
                <tr key={`${row.siteId}-${row.batchId}`}>
                  <td>
                    <strong>{row.siteCode}</strong> — {row.siteName}
                  </td>
                  <td>{row.batchNo}</td>
                  <td>
                    <code>{row.batchId}</code>
                  </td>
                  <td>{new Date(row.expiryDate).toLocaleDateString()}</td>
                  <td>
                    <span className="badge badge-green">{row.onHand}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="card">
        <h2 style={{ margin: '0 0 12px 0', fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: 8 }}>
          <Truck size={18} color="var(--primary)" />
          In-Transit (Van Stock)
        </h2>
        {inTransit.length === 0 ? (
          <div style={{ color: 'var(--muted)' }}>No stock currently in transit for this item.</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Transfer ID</th>
                <th>From Site</th>
                <th>To Site</th>
                <th>Quantity</th>
              </tr>
            </thead>
            <tbody>
              {inTransit.map((t, idx) => (
                <tr key={`${t.transferId}-${idx}`}>
                  <td><code>{t.transferId}</code></td>
                  <td>{t.fromSiteId}</td>
                  <td>{t.toSiteId}</td>
                  <td>{t.quantity}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
