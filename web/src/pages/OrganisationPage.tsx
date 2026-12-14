import {
  Building2,
  MapPin,
  Plus,
  Power,
  Settings,
  Users,
} from 'lucide-react';
import React, { useCallback, useEffect, useState } from 'react';
import { ApiError, apiFetch } from '../api/client';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { Company, LocationBin, Site, SiteType, UserProfile, UserRole } from '../types';

type OrgSubTab = 'sites' | 'bins' | 'staff' | 'company';

const ALL_ROLES: Array<{ value: UserRole; label: string }> = [
  { value: 'ADMINISTRATOR', label: 'Administrator' },
  { value: 'WAREHOUSE_MANAGER', label: 'Warehouse Manager' },
  { value: 'PHARMACIST', label: 'Pharmacist' },
  { value: 'STORE_MANAGER', label: 'Store Manager' },
  { value: 'STORE_STAFF', label: 'Counter Staff' },
  { value: 'VIEWER', label: 'Viewer (Accounts)' },
];

export function OrganisationPage() {
  const { user, refreshProfile } = useAuth();
  const [subTab, setSubTab] = useState<OrgSubTab>('sites');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [sites, setSites] = useState<Site[]>([]);
  const [selectedSiteId, setSelectedSiteId] = useState<string>('');
  const [locations, setLocations] = useState<LocationBin[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [company, setCompany] = useState<Company | null>(null);

  // Modals
  const [siteModalOpen, setSiteModalOpen] = useState(false);
  const [editingSite, setEditingSite] = useState<Site | null>(null);
  const [siteForm, setSiteForm] = useState({
    code: '',
    name: '',
    type: 'STORE' as SiteType,
    address: '',
    phone: '',
    is24Hours: false,
  });

  const [binModalOpen, setBinModalOpen] = useState(false);
  const [binForm, setBinForm] = useState({ code: '', name: '', zone: '' });

  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [userForm, setUserForm] = useState({
    email: '',
    employeeCode: '',
    fullName: '',
    phone: '',
    password: '',
    role: 'STORE_STAFF' as UserRole,
    siteIds: [] as string[],
  });

  const [companyForm, setCompanyForm] = useState({
    name: '',
    address: '',
    phone: '',
    email: '',
    gstin: '',
    drugLicenseNo: '',
    nearExpiryDaysDefault: 60,
  });

  const isAdmin = user?.role === 'ADMINISTRATOR';
  const mySiteIds = new Set(user?.sites.map((s) => s.id) ?? []);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [sitesRes, usersRes, companyRes] = await Promise.all([
        apiFetch<{ sites: Site[] }>('/organisation/sites?includeInactive=true'),
        apiFetch<{ users: UserProfile[] }>('/organisation/users'),
        apiFetch<{ company: Company }>('/organisation/company'),
      ]);
      setSites(sitesRes.sites);
      setUsers(usersRes.users);
      setCompany(companyRes.company);
      setCompanyForm({
        name: companyRes.company.name,
        address: companyRes.company.address ?? '',
        phone: companyRes.company.phone ?? '',
        email: companyRes.company.email ?? '',
        gstin: companyRes.company.gstin ?? '',
        drugLicenseNo: companyRes.company.drugLicenseNo ?? '',
        nearExpiryDaysDefault: companyRes.company.nearExpiryDaysDefault,
      });
      if (!selectedSiteId && sitesRes.sites.length > 0) {
        setSelectedSiteId(sitesRes.sites[0].id);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load organisation data');
    }
  }, [selectedSiteId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const loadLocations = useCallback(async (siteId: string) => {
    if (!siteId) return;
    try {
      const res = await apiFetch<{ locations: LocationBin[] }>(
        `/organisation/sites/${siteId}/locations?includeInactive=true`,
      );
      setLocations(res.locations);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load racks/bins');
    }
  }, []);

  useEffect(() => {
    if (subTab === 'bins' && selectedSiteId) {
      void loadLocations(selectedSiteId);
    }
  }, [subTab, selectedSiteId, loadLocations]);

  function openNewSite() {
    setEditingSite(null);
    setSiteForm({ code: '', name: '', type: 'STORE', address: '', phone: '', is24Hours: false });
    setSiteModalOpen(true);
  }

  function openEditSite(site: Site) {
    setEditingSite(site);
    setSiteForm({
      code: site.code,
      name: site.name,
      type: site.type,
      address: site.address ?? '',
      phone: site.phone ?? '',
      is24Hours: site.is24Hours,
    });
    setSiteModalOpen(true);
  }

  async function saveSite(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      if (editingSite) {
        await apiFetch(`/organisation/sites/${editingSite.id}`, {
          method: 'PATCH',
          body: JSON.stringify(siteForm),
        });
        setNotice('Site updated.');
      } else {
        await apiFetch('/organisation/sites', {
          method: 'POST',
          body: JSON.stringify(siteForm),
        });
        setNotice('Site created.');
      }
      setSiteModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save site');
    }
  }

  async function toggleSiteStatus(site: Site) {
    setError(null);
    try {
      await apiFetch(`/organisation/sites/${site.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !site.isActive }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to change site status');
    }
  }

  async function saveBin(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSiteId) return;
    setError(null);
    try {
      await apiFetch(`/organisation/sites/${selectedSiteId}/locations`, {
        method: 'POST',
        body: JSON.stringify(binForm),
      });
      setBinModalOpen(false);
      setBinForm({ code: '', name: '', zone: '' });
      setNotice('Rack / Bin added.');
      await loadLocations(selectedSiteId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to add rack/bin');
    }
  }

  async function toggleBinStatus(bin: LocationBin) {
    setError(null);
    try {
      await apiFetch(`/organisation/locations/${bin.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !bin.isActive }),
      });
      await loadLocations(bin.siteId);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update rack/bin');
    }
  }

  function openNewUser() {
    setEditingUser(null);
    setUserForm({
      email: '',
      employeeCode: '',
      fullName: '',
      phone: '',
      password: '',
      role: 'STORE_STAFF',
      siteIds: sites.filter((s) => s.isActive).slice(0, 1).map((s) => s.id),
    });
    setUserModalOpen(true);
  }

  function openEditUser(u: UserProfile) {
    setEditingUser(u);
    setUserForm({
      email: u.email,
      employeeCode: u.employeeCode ?? '',
      fullName: u.fullName,
      phone: u.phone ?? '',
      password: '',
      role: u.role,
      siteIds: u.sites.map((s) => s.id),
    });
    setUserModalOpen(true);
  }

  function toggleUserSite(siteId: string) {
    setUserForm((prev) => ({
      ...prev,
      siteIds: prev.siteIds.includes(siteId)
        ? prev.siteIds.filter((id) => id !== siteId)
        : [...prev.siteIds, siteId],
    }));
  }

  async function saveUser(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      if (editingUser) {
        await apiFetch(`/organisation/users/${editingUser.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            employeeCode: userForm.employeeCode,
            fullName: userForm.fullName,
            phone: userForm.phone,
            role: userForm.role,
            siteIds: userForm.siteIds,
            ...(userForm.password ? { password: userForm.password } : {}),
          }),
        });
        setNotice('Staff member updated.');
      } else {
        await apiFetch('/organisation/users', {
          method: 'POST',
          body: JSON.stringify(userForm),
        });
        setNotice('Staff member created.');
      }
      setUserModalOpen(false);
      await loadData();
      await refreshProfile();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save staff member');
    }
  }

  async function toggleUserStatus(u: UserProfile) {
    setError(null);
    try {
      await apiFetch(`/organisation/users/${u.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !u.isActive }),
      });
      setNotice(u.isActive ? `${u.fullName} switched off immediately.` : `${u.fullName} reactivated.`);
      await loadData();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update staff status');
    }
  }

  async function saveCompany(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/organisation/company', {
        method: 'PATCH',
        body: JSON.stringify(companyForm),
      });
      setNotice('Company settings saved.');
      await loadData();
      await refreshProfile();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save company settings');
    }
  }

  const canManageSelectedSiteBins =
    isAdmin ||
    ((user?.role === 'WAREHOUSE_MANAGER' || user?.role === 'STORE_MANAGER') &&
      mySiteIds.has(selectedSiteId));

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '1.3rem' }}>Organisation</h1>
          <div style={{ fontSize: '0.88rem', color: 'var(--muted)' }}>
            Sites, Racks/Bins, Staff Roles & Company Letterhead
          </div>
        </div>

        <div className="nav-tabs">
          <button
            type="button"
            className={`nav-tab ${subTab === 'sites' ? 'active' : ''}`}
            onClick={() => setSubTab('sites')}
          >
            <Building2 size={16} />
            Sites
          </button>
          <button
            type="button"
            className={`nav-tab ${subTab === 'bins' ? 'active' : ''}`}
            onClick={() => setSubTab('bins')}
          >
            <MapPin size={16} />
            Racks & Bins
          </button>
          <button
            type="button"
            className={`nav-tab ${subTab === 'staff' ? 'active' : ''}`}
            onClick={() => setSubTab('staff')}
          >
            <Users size={16} />
            Staff
          </button>
          <button
            type="button"
            className={`nav-tab ${subTab === 'company' ? 'active' : ''}`}
            onClick={() => setSubTab('company')}
          >
            <Settings size={16} />
            Company
          </button>
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}
      {notice && (
        <div
          className="card"
          style={{
            padding: '10px 14px',
            background: 'var(--primary-soft)',
            borderColor: '#96d3b4',
            color: 'var(--primary)',
            fontWeight: 600,
          }}
        >
          {notice}
        </div>
      )}

      {subTab === 'sites' && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Sites ({sites.length})</h2>
            {isAdmin && (
              <button type="button" className="btn btn-primary" onClick={openNewSite}>
                <Plus size={18} />
                Add Site
              </button>
            )}
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Name</th>
                  <th>Type</th>
                  <th>Address</th>
                  <th>Status</th>
                  {isAdmin && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {sites.map((s) => (
                  <tr key={s.id}>
                    <td><strong>{s.code}</strong></td>
                    <td>
                      {s.name}{' '}
                      {s.is24Hours && <span className="badge badge-blue">24h</span>}
                    </td>
                    <td>
                      <span className={`badge ${s.type === 'WAREHOUSE' ? 'badge-blue' : 'badge-gray'}`}>
                        {s.type}
                      </span>
                    </td>
                    <td>{s.address ?? '—'}</td>
                    <td>
                      <span className={`badge ${s.isActive ? 'badge-green' : 'badge-red'}`}>
                        {s.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    {isAdmin && (
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => openEditSite(s)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className={`btn btn-sm ${s.isActive ? 'btn-danger' : 'btn-secondary'}`}
                            onClick={() => void toggleSiteStatus(s)}
                          >
                            {s.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'bins' && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <label htmlFor="site-select" style={{ fontWeight: 700 }}>Site:</label>
              <select
                id="site-select"
                className="select"
                style={{ width: 280 }}
                value={selectedSiteId}
                onChange={(e) => setSelectedSiteId(e.target.value)}
              >
                {sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))}
              </select>
            </div>

            {canManageSelectedSiteBins && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setBinModalOpen(true)}
              >
                <Plus size={18} />
                Add Rack / Bin
              </button>
            )}
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Bin Code</th>
                  <th>Name</th>
                  <th>Zone</th>
                  <th>Status</th>
                  {canManageSelectedSiteBins && <th>Action</th>}
                </tr>
              </thead>
              <tbody>
                {locations.length === 0 ? (
                  <tr>
                    <td colSpan={5} style={{ color: 'var(--muted)' }}>
                      No racks or bins configured for this site yet.
                    </td>
                  </tr>
                ) : (
                  locations.map((loc) => (
                    <tr key={loc.id}>
                      <td><strong>{loc.code}</strong></td>
                      <td>{loc.name}</td>
                      <td>{loc.zone ?? '—'}</td>
                      <td>
                        <span className={`badge ${loc.isActive ? 'badge-green' : 'badge-red'}`}>
                          {loc.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      {canManageSelectedSiteBins && (
                        <td>
                          <button
                            type="button"
                            className={`btn btn-sm ${loc.isActive ? 'btn-danger' : 'btn-secondary'}`}
                            onClick={() => void toggleBinStatus(loc)}
                          >
                            {loc.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'staff' && (
        <div className="card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Staff & Roles ({users.length})</h2>
            {isAdmin && (
              <button type="button" className="btn btn-primary" onClick={openNewUser}>
                <Plus size={18} />
                Add Staff
              </button>
            )}
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Staff</th>
                  <th>Role</th>
                  <th>Assigned Sites</th>
                  <th>Status</th>
                  {isAdmin && <th>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td>
                      <div style={{ fontWeight: 700 }}>{u.fullName}</div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
                        {u.email} {u.employeeCode ? `• ${u.employeeCode}` : ''}
                      </div>
                    </td>
                    <td>
                      <span className="badge badge-blue">{u.role}</span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                        {u.sites.map((s) => (
                          <span key={s.id} className="badge badge-gray">
                            {s.code}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td>
                      <span className={`badge ${u.isActive ? 'badge-green' : 'badge-red'}`}>
                        {u.isActive ? 'Active' : 'Switched Off'}
                      </span>
                    </td>
                    {isAdmin && (
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => openEditUser(u)}
                          >
                            Edit
                          </button>
                          {u.id !== user?.id && (
                            <button
                              type="button"
                              className={`btn btn-sm ${u.isActive ? 'btn-danger' : 'btn-secondary'}`}
                              onClick={() => void toggleUserStatus(u)}
                            >
                              <Power size={14} />
                              {u.isActive ? 'Switch Off' : 'Reactivate'}
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'company' && company && (
        <div className="card">
          <h2 style={{ margin: '0 0 14px 0', fontSize: '1.1rem' }}>
            Company Profile & A4 Letterhead ({company.code})
          </h2>
          <form onSubmit={saveCompany} style={{ display: 'grid', gap: 14 }}>
            <div className="form-grid">
              <div className="field">
                <label>Company Name</label>
                <input
                  className="input"
                  disabled={!isAdmin}
                  value={companyForm.name}
                  onChange={(e) => setCompanyForm({ ...companyForm, name: e.target.value })}
                />
              </div>
              <div className="field">
                <label>GSTIN</label>
                <input
                  className="input"
                  disabled={!isAdmin}
                  value={companyForm.gstin}
                  onChange={(e) => setCompanyForm({ ...companyForm, gstin: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Drug Licence No(s)</label>
                <input
                  className="input"
                  disabled={!isAdmin}
                  value={companyForm.drugLicenseNo}
                  onChange={(e) =>
                    setCompanyForm({ ...companyForm, drugLicenseNo: e.target.value })
                  }
                />
              </div>
              <div className="field">
                <label>Default Near-Expiry Window (Days)</label>
                <input
                  type="number"
                  className="input"
                  disabled={!isAdmin}
                  value={companyForm.nearExpiryDaysDefault}
                  onChange={(e) =>
                    setCompanyForm({
                      ...companyForm,
                      nearExpiryDaysDefault: Number(e.target.value),
                    })
                  }
                />
              </div>
              <div className="field">
                <label>Phone</label>
                <input
                  className="input"
                  disabled={!isAdmin}
                  value={companyForm.phone}
                  onChange={(e) => setCompanyForm({ ...companyForm, phone: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Email</label>
                <input
                  className="input"
                  disabled={!isAdmin}
                  value={companyForm.email}
                  onChange={(e) => setCompanyForm({ ...companyForm, email: e.target.value })}
                />
              </div>
            </div>
            <div className="field">
              <label>Registered Address</label>
              <input
                className="input"
                disabled={!isAdmin}
                value={companyForm.address}
                onChange={(e) => setCompanyForm({ ...companyForm, address: e.target.value })}
              />
            </div>

            {isAdmin && (
              <div>
                <button type="submit" className="btn btn-primary">
                  Save Company Settings
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      {siteModalOpen && (
        <Modal
          title={editingSite ? 'Edit Site' : 'Add Site'}
          onClose={() => setSiteModalOpen(false)}
        >
          <form onSubmit={saveSite} style={{ display: 'grid', gap: 12 }}>
            <div className="form-grid">
              <div className="field">
                <label>Site Code</label>
                <input
                  className="input"
                  required
                  disabled={Boolean(editingSite)}
                  placeholder="ST-CIDCO"
                  value={siteForm.code}
                  onChange={(e) => setSiteForm({ ...siteForm, code: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Site Type</label>
                <select
                  className="select"
                  value={siteForm.type}
                  onChange={(e) => setSiteForm({ ...siteForm, type: e.target.value as SiteType })}
                >
                  <option value="STORE">Store</option>
                  <option value="WAREHOUSE">Warehouse</option>
                </select>
              </div>
            </div>
            <div className="field">
              <label>Site Name</label>
              <input
                className="input"
                required
                value={siteForm.name}
                onChange={(e) => setSiteForm({ ...siteForm, name: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Address</label>
              <input
                className="input"
                value={siteForm.address}
                onChange={(e) => setSiteForm({ ...siteForm, address: e.target.value })}
              />
            </div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={siteForm.is24Hours}
                onChange={(e) => setSiteForm({ ...siteForm, is24Hours: e.target.checked })}
              />
              Open 24 Hours (Night Store)
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setSiteModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Save Site
              </button>
            </div>
          </form>
        </Modal>
      )}

      {binModalOpen && (
        <Modal title="Add Rack / Bin" onClose={() => setBinModalOpen(false)}>
          <form onSubmit={saveBin} style={{ display: 'grid', gap: 12 }}>
            <div className="field">
              <label>Bin Code</label>
              <input
                className="input"
                required
                placeholder="RACK-C2"
                value={binForm.code}
                onChange={(e) => setBinForm({ ...binForm, code: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Name</label>
              <input
                className="input"
                required
                placeholder="Shelf C2"
                value={binForm.name}
                onChange={(e) => setBinForm({ ...binForm, name: e.target.value })}
              />
            </div>
            <div className="field">
              <label>Zone / Category (Optional)</label>
              <input
                className="input"
                placeholder="Cold Storage / Schedule H"
                value={binForm.zone}
                onChange={(e) => setBinForm({ ...binForm, zone: e.target.value })}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setBinModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Save Bin
              </button>
            </div>
          </form>
        </Modal>
      )}

      {userModalOpen && (
        <Modal
          title={editingUser ? 'Edit Staff Member' : 'Add Staff Member'}
          onClose={() => setUserModalOpen(false)}
        >
          <form onSubmit={saveUser} style={{ display: 'grid', gap: 12 }}>
            <div className="form-grid">
              <div className="field">
                <label>Full Name</label>
                <input
                  className="input"
                  required
                  value={userForm.fullName}
                  onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Email</label>
                <input
                  type="email"
                  className="input"
                  required
                  disabled={Boolean(editingUser)}
                  value={userForm.email}
                  onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Employee Code</label>
                <input
                  className="input"
                  placeholder="GK-007"
                  value={userForm.employeeCode}
                  onChange={(e) => setUserForm({ ...userForm, employeeCode: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Role</label>
                <select
                  className="select"
                  value={userForm.role}
                  onChange={(e) => setUserForm({ ...userForm, role: e.target.value as UserRole })}
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r.value} value={r.value}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field">
              <label>{editingUser ? 'Reset Password (Optional)' : 'Password (min 8 chars)'}</label>
              <input
                type="password"
                className="input"
                required={!editingUser}
                minLength={8}
                value={userForm.password}
                onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
              />
            </div>

            <div className="field">
              <label>Assigned Sites (at least 1)</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 8 }}>
                {sites
                  .filter((s) => s.isActive)
                  .map((s) => (
                    <label
                      key={s.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '8px 10px',
                        border: '1px solid var(--border)',
                        borderRadius: 8,
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={userForm.siteIds.includes(s.id)}
                        onChange={() => toggleUserSite(s.id)}
                      />
                      <span>
                        <strong>{s.code}</strong> — {s.name}
                      </span>
                    </label>
                  ))}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setUserModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={userForm.siteIds.length === 0}
              >
                Save Staff
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
