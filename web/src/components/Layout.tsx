import {
  AlertTriangle,
  ArrowRightLeft,
  Boxes,
  Building2,
  ClipboardCheck,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Package,
} from 'lucide-react';
import React from 'react';
import { useAuth } from '../context/AuthContext';

export type NavTab =
  | 'overview'
  | 'items'
  | 'stock'
  | 'receiving'
  | 'transfers'
  | 'counts'
  | 'recalls'
  | 'organisation';

interface LayoutProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  children: React.ReactNode;
}

const ROLE_LABELS: Record<string, string> = {
  ADMINISTRATOR: 'Administrator',
  WAREHOUSE_MANAGER: 'Warehouse Mgr',
  PHARMACIST: 'Pharmacist',
  STORE_MANAGER: 'Store Mgr',
  STORE_STAFF: 'Counter Staff',
  VIEWER: 'Viewer',
};

export function Layout({ activeTab, onTabChange, children }: LayoutProps) {
  const { user, logout } = useAuth();

  if (!user) return null;

  return (
    <div>
      <header className="topbar">
        <div className="topbar-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: '1.1rem', color: 'var(--primary)' }}>
                StockRoom
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--muted)' }}>
                {user.companyName ?? 'Greenkettle Pharmacy Group'}
              </div>
            </div>

            <nav className="nav-tabs" aria-label="Main navigation">
              <button
                type="button"
                className={`nav-tab ${activeTab === 'overview' ? 'active' : ''}`}
                onClick={() => onTabChange('overview')}
              >
                <LayoutDashboard size={18} />
                Overview
              </button>
              <button
                type="button"
                className={`nav-tab ${activeTab === 'items' ? 'active' : ''}`}
                onClick={() => onTabChange('items')}
              >
                <Package size={18} />
                Items
              </button>
              <button
                type="button"
                className={`nav-tab ${activeTab === 'stock' ? 'active' : ''}`}
                onClick={() => onTabChange('stock')}
              >
                <Boxes size={18} />
                Stock
              </button>
              <button
                type="button"
                className={`nav-tab ${activeTab === 'receiving' ? 'active' : ''}`}
                onClick={() => onTabChange('receiving')}
              >
                <ClipboardCheck size={18} />
                Receiving
              </button>
              <button
                type="button"
                className={`nav-tab ${activeTab === 'transfers' ? 'active' : ''}`}
                onClick={() => onTabChange('transfers')}
              >
                <ArrowRightLeft size={18} />
                Transfers
              </button>
              <button
                type="button"
                className={`nav-tab ${activeTab === 'counts' ? 'active' : ''}`}
                onClick={() => onTabChange('counts')}
              >
                <ClipboardList size={18} />
                Counts
              </button>
              <button
                type="button"
                className={`nav-tab ${activeTab === 'recalls' ? 'active' : ''}`}
                onClick={() => onTabChange('recalls')}
              >
                <AlertTriangle size={18} />
                Recalls
              </button>
              <button
                type="button"
                className={`nav-tab ${activeTab === 'organisation' ? 'active' : ''}`}
                onClick={() => onTabChange('organisation')}
              >
                <Building2 size={18} />
                Organisation
              </button>
            </nav>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{user.fullName}</div>
              <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end', marginTop: 2 }}>
                <span className="badge badge-green">{ROLE_LABELS[user.role] ?? user.role}</span>
                <span className="badge badge-gray">
                  {user.sites.length} {user.sites.length === 1 ? 'Site' : 'Sites'}
                </span>
              </div>
            </div>
            <button type="button" className="btn btn-secondary" onClick={logout}>
              <LogOut size={17} />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="container">{children}</main>
    </div>
  );
}
