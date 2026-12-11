import { Building2, MapPin, Package, ShieldAlert, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Product, Site, UserProfile } from '../types';
import { NavTab } from '../components/Layout';

export function DashboardPage({ onNavigate }: { onNavigate: (tab: NavTab) => void }) {
  const { user } = useAuth();
  const [sites, setSites] = useState<Site[]>([]);
  const [usersCount, setUsersCount] = useState(0);
  const [productTotal, setProductTotal] = useState(0);
  const [scheduleHTotal, setScheduleHTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [sitesRes, usersRes, prodRes, schRes] = await Promise.all([
          apiFetch<{ sites: Site[] }>('/organisation/sites'),
          apiFetch<{ users: UserProfile[] }>('/organisation/users'),
          apiFetch<{ items: Product[]; total: number }>('/products?limit=1'),
          apiFetch<{ items: Product[]; total: number }>('/products?scheduleType=SCHEDULE_H&limit=1'),
        ]);
        if (cancelled) return;
        setSites(sitesRes.sites);
        setUsersCount(usersRes.users.filter((u) => u.isActive).length);
        setProductTotal(prodRes.total);
        setScheduleHTotal(schRes.total);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!user) return null;

  const mySiteIds = new Set(user.sites.map((s) => s.id));

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div className="card">
        <h1 style={{ margin: '0 0 6px 0', fontSize: '1.35rem' }}>
          Welcome, {user.fullName}
        </h1>
        <p style={{ margin: 0, color: 'var(--muted)' }}>
          Company: <strong>{user.companyName}</strong> • Assigned Sites:{' '}
          {user.sites.map((s) => s.name).join(', ') || 'None'}
        </p>
      </div>

      <div className="grid-stats">
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--muted)', fontWeight: 600 }}>Active Sites</span>
            <Building2 size={20} color="var(--primary)" />
          </div>
          <div style={{ fontSize: '1.9rem', fontWeight: 800, marginTop: 8 }}>
            {loading ? '—' : sites.length}
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--muted)', fontWeight: 600 }}>Active Staff</span>
            <Users size={20} color="var(--primary)" />
          </div>
          <div style={{ fontSize: '1.9rem', fontWeight: 800, marginTop: 8 }}>
            {loading ? '—' : usersCount}
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--muted)', fontWeight: 600 }}>Items in Catalogue</span>
            <Package size={20} color="var(--primary)" />
          </div>
          <div style={{ fontSize: '1.9rem', fontWeight: 800, marginTop: 8 }}>
            {loading ? '—' : productTotal}
          </div>
        </div>

        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: 'var(--muted)', fontWeight: 600 }}>Schedule H Items</span>
            <ShieldAlert size={20} color="var(--warn)" />
          </div>
          <div style={{ fontSize: '1.9rem', fontWeight: 800, marginTop: 8 }}>
            {loading ? '—' : scheduleHTotal}
          </div>
        </div>
      </div>

      <div className="card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            marginBottom: 14,
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: '1.1rem' }}>All Company Sites</h2>
            <div style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
              You can view all sites and act on your assigned site(s) (BRD R2).
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn btn-primary" onClick={() => onNavigate('items')}>
              <Package size={18} />
              Search Items
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => onNavigate('organisation')}
            >
              <Building2 size={18} />
              Manage Organisation
            </button>
          </div>
        </div>

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Site Name</th>
                <th>Type</th>
                <th>Access</th>
              </tr>
            </thead>
            <tbody>
              {sites.map((site) => {
                const canAct = user.role === 'ADMINISTRATOR' || mySiteIds.has(site.id);
                return (
                  <tr key={site.id}>
                    <td>
                      <strong>{site.code}</strong>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <MapPin size={15} color="var(--muted)" />
                        <span>{site.name}</span>
                        {site.is24Hours && <span className="badge badge-blue">24h</span>}
                      </div>
                    </td>
                    <td>
                      <span className={`badge ${site.type === 'WAREHOUSE' ? 'badge-blue' : 'badge-gray'}`}>
                        {site.type}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${canAct ? 'badge-green' : 'badge-gray'}`}>
                        {canAct ? 'Assigned (Can Act)' : 'Read Only'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
