import { Printer } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Company, RecallPullList, RecallSummary, Site } from '../types';

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toISOString().slice(0, 10);
}

interface LetterheadProps {
  company: Company | null;
  fallbackCompanyName?: string;
  recall: RecallPullList['recall'];
  siteLabel: string;
  siteDetails?: Site;
}

function TransferNoteLetterhead({
  company,
  fallbackCompanyName,
  recall,
  siteLabel,
  siteDetails,
}: LetterheadProps) {
  return (
    <>
      <div className="letterhead">
        <div>
          <div style={{ fontSize: '1.2rem', fontWeight: 800 }}>
            {company?.name ?? fallbackCompanyName ?? 'Greenkettle Pharmacy Group'}
          </div>
          {company?.address && (
            <div style={{ fontSize: '0.86rem', color: 'var(--muted)' }}>{company.address}</div>
          )}
          <div style={{ fontSize: '0.82rem', color: 'var(--muted)', marginTop: 4 }}>
            {[
              company?.phone ? `Tel: ${company.phone}` : null,
              company?.gstin ? `GSTIN: ${company.gstin}` : null,
              company?.drugLicenseNo ? `DL: ${company.drugLicenseNo}` : null,
            ]
              .filter(Boolean)
              .join(' • ')}
          </div>
        </div>

        <div style={{ textAlign: 'right' }}>
          <div style={{ fontWeight: 800, fontSize: '1rem', letterSpacing: '0.03em' }}>
            RECALL PULL LIST
          </div>
          <div style={{ fontSize: '0.86rem', color: 'var(--muted)' }}>
            {recall.recallNo} • {recall.status}
          </div>
          <div style={{ fontWeight: 700, marginTop: 4 }}>{siteLabel}</div>
          {siteDetails?.address && (
            <div style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>{siteDetails.address}</div>
          )}
          {siteDetails?.drugLicenseNo && (
            <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
              DL: {siteDetails.drugLicenseNo}
            </div>
          )}
        </div>
      </div>

      <div className="recall-banner">
        <div>
          <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--danger)', textTransform: 'uppercase' }}>
            Batch Number
          </div>
          <div style={{ fontWeight: 800, fontSize: '1.05rem' }}>{recall.batchNo}</div>
        </div>
        <div>
          <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--danger)', textTransform: 'uppercase' }}>
            Medicine Name
          </div>
          <div style={{ fontWeight: 800, fontSize: '1.05rem' }}>{recall.productName}</div>
        </div>
        <div>
          <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--danger)', textTransform: 'uppercase' }}>
            Recall Date
          </div>
          <div style={{ fontWeight: 800, fontSize: '1.05rem' }}>{formatDate(recall.createdAt)}</div>
        </div>
        <div>
          <div style={{ fontSize: '0.76rem', fontWeight: 700, color: 'var(--danger)', textTransform: 'uppercase' }}>
            Reason
          </div>
          <div style={{ fontWeight: 600 }}>{recall.reason}</div>
        </div>
      </div>
    </>
  );
}

export function RecallsPage() {
  const { user } = useAuth();
  const [recalls, setRecalls] = useState<RecallSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [pullList, setPullList] = useState<RecallPullList | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [sites, setSites] = useState<Site[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingPullList, setLoadingPullList] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const [recallsRes, compRes, sitesRes] = await Promise.all([
          apiFetch<RecallSummary[]>('/recalls'),
          apiFetch<{ company: Company }>('/organisation/company'),
          apiFetch<{ sites: Site[] }>('/organisation/sites'),
        ]);
        if (cancelled) return;
        setRecalls(recallsRes);
        setCompany(compRes.company);
        setSites(sitesRes.sites);
        if (recallsRes.length > 0) {
          const preferred = recallsRes.find((r) => r.status === 'ACTIVE') ?? recallsRes[0];
          setSelectedId(preferred.id);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load recalls');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setPullList(null);
      return;
    }
    let cancelled = false;
    async function loadPullList() {
      setLoadingPullList(true);
      setError(null);
      try {
        const data = await apiFetch<RecallPullList>(`/recalls/${selectedId}/pull-list`);
        if (!cancelled) setPullList(data);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load pull list');
        }
      } finally {
        if (!cancelled) setLoadingPullList(false);
      }
    }
    void loadPullList();
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const siteById = useMemo(() => new Map(sites.map((s) => [s.id, s])), [sites]);

  if (!user) return null;

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div className="card no-print">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h1 style={{ margin: '0 0 4px 0', fontSize: '1.25rem' }}>
              Batch Recalls &amp; Pull Lists
            </h1>
            <p style={{ margin: 0, color: 'var(--muted)', fontSize: '0.9rem' }}>
              One printable pull-list page per shop on the company transfer-note letterhead.
            </p>
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            {recalls.length > 0 && (
              <select
                aria-label="Select recall"
                className="select"
                style={{ width: 'auto', minWidth: 260 }}
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
              >
                {recalls.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.recallNo} — {r.product.name} ({r.batchNo}) [{r.status}]
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              className="btn btn-primary"
              disabled={!pullList || loadingPullList}
              onClick={() => window.print()}
            >
              <Printer size={18} />
              Print Pull List
            </button>
          </div>
        </div>
      </div>

      {error && <div className="alert-error no-print">{error}</div>}

      {loading ? (
        <div className="card" style={{ color: 'var(--muted)' }}>
          Loading recalls...
        </div>
      ) : recalls.length === 0 ? (
        <div className="card" style={{ color: 'var(--muted)' }}>
          No batch recalls recorded yet.
        </div>
      ) : loadingPullList ? (
        <div className="card" style={{ color: 'var(--muted)' }}>
          Loading pull list...
        </div>
      ) : pullList && pullList.shops.length === 0 && pullList.van.lines.length === 0 ? (
        <div className="pull-list-page">
          <TransferNoteLetterhead
            company={company}
            fallbackCompanyName={user.companyName}
            recall={pullList.recall}
            siteLabel="All Sites"
          />
          <p style={{ margin: 0, color: 'var(--muted)' }}>
            No stock on hand or in transit for batch <strong>{pullList.recall.batchNo}</strong>.
          </p>
        </div>
      ) : pullList ? (
        <div className="pull-list-pages">
          {pullList.shops.map((shop) => (
            <section
              key={shop.siteId}
              className="pull-list-page"
              aria-label={`Pull list for ${shop.siteName}`}
            >
              <TransferNoteLetterhead
                company={company}
                fallbackCompanyName={user.companyName}
                recall={pullList.recall}
                siteLabel={`${shop.siteName} (${shop.siteCode})`}
                siteDetails={siteById.get(shop.siteId)}
              />

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>SKU</th>
                      <th>Pack Variant</th>
                      <th>Expiry Date</th>
                      <th>Packs</th>
                      <th>Units ({pullList.recall.baseUnit})</th>
                      <th>Pulled / Sign-off</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shop.items.map((item) => (
                      <tr key={item.batchId}>
                        <td>
                          <strong>{item.sku}</strong>
                        </td>
                        <td>{item.packLabel}</td>
                        <td>{formatDate(item.expiryDate)}</td>
                        <td>{item.packsOnHand}</td>
                        <td>
                          <strong>{item.quantityOnHand}</strong>
                        </td>
                        <td style={{ color: 'var(--muted)' }}>[ ] Qty: ______ Sign: ______</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginTop: 14,
                  fontSize: '0.9rem',
                  fontWeight: 700,
                }}
              >
                <span>Site Total to Pull:</span>
                <span>
                  {shop.totalUnits} {pullList.recall.baseUnit}
                </span>
              </div>
            </section>
          ))}

          {pullList.van.lines.length > 0 && (
            <section className="pull-list-page" aria-label="In-Transit Van Pull List">
              <TransferNoteLetterhead
                company={company}
                fallbackCompanyName={user.companyName}
                recall={pullList.recall}
                siteLabel="In Transit (Van)"
              />

              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Transfer No</th>
                      <th>SKU</th>
                      <th>Driver / Vehicle</th>
                      <th>Dispatched</th>
                      <th>Units ({pullList.recall.baseUnit})</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pullList.van.lines.map((line) => (
                      <tr key={`${line.transferId}-${line.batchId}`}>
                        <td>
                          <strong>{line.transferNo}</strong>
                        </td>
                        <td>{line.sku}</td>
                        <td>
                          {[line.driverName, line.vehicleNo].filter(Boolean).join(' • ') || '—'}
                        </td>
                        <td>{line.dispatchedAt ? formatDate(line.dispatchedAt) : '—'}</td>
                        <td>
                          <strong>{line.quantity}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginTop: 14,
                  fontSize: '0.9rem',
                  fontWeight: 700,
                }}
              >
                <span>In-Transit Total:</span>
                <span>
                  {pullList.van.totalUnits} {pullList.recall.baseUnit}
                </span>
              </div>
            </section>
          )}
        </div>
      ) : null}
    </div>
  );
}
