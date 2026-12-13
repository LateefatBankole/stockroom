import {
  Layers,
  Plus,
  Search,
  ShieldAlert,
} from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, apiFetch } from '../api/client';
import { Modal } from '../components/Modal';
import { useAuth } from '../context/AuthContext';
import { Product, ProductVariant, ScheduleType } from '../types';

type ItemFilter = 'all' | 'active' | 'schedule_h' | 'discontinued';

export function ItemMasterPage() {
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ItemFilter>('all');
  const [items, setItems] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create / Edit item modal
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Product | null>(null);
  const [itemForm, setItemForm] = useState({
    name: '',
    genericName: '',
    manufacturer: '',
    form: 'Tablet',
    strength: '',
    hsnCode: '',
    itemGroup: '',
    baseUnit: 'tablet',
    scheduleType: 'NONE' as ScheduleType,
    initialSku: '',
    initialBarcode: '',
    initialPackLabel: 'Strip of 10',
    initialUnitsPerPack: 10,
    initialCostPerPack: '',
  });

  // Pack Variants modal
  const [packsItem, setPacksItem] = useState<Product | null>(null);
  const [newVariantForm, setNewVariantForm] = useState({
    sku: '',
    barcode: '',
    packLabel: '',
    unitsPerPack: 1,
    defaultCostPerPack: '',
    mrpPerPack: '',
  });

  const requestCounter = useRef(0);

  const canEditItems =
    user?.role === 'ADMINISTRATOR' ||
    user?.role === 'WAREHOUSE_MANAGER' ||
    user?.role === 'PHARMACIST';
  const isPharmacist = user?.role === 'PHARMACIST';

  const fetchProducts = useCallback(async (queryText: string, activeFilter: ItemFilter) => {
    const reqId = ++requestCounter.current;
    setError(null);
    const started = performance.now();
    try {
      const params = new URLSearchParams();
      if (queryText.trim()) params.set('search', queryText.trim());
      if (activeFilter === 'active') params.set('includeDiscontinued', 'false');
      if (activeFilter === 'schedule_h') params.set('scheduleType', 'SCHEDULE_H');
      params.set('limit', '50');

      const res = await apiFetch<{ items: Product[]; total: number }>(
        `/products?${params.toString()}`,
      );
      if (reqId !== requestCounter.current) return;

      const list =
        activeFilter === 'discontinued'
          ? res.items.filter((i) => i.isDiscontinued)
          : res.items;
      setItems(list);
      setTotal(activeFilter === 'discontinued' ? list.length : res.total);
      setLatencyMs(Math.round(performance.now() - started));
    } catch (err) {
      if (reqId !== requestCounter.current) return;
      setError(err instanceof ApiError ? err.message : 'Failed to load items');
    } finally {
      if (reqId === requestCounter.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchProducts(search, filter);
    }, 150);
    return () => clearTimeout(timer);
  }, [search, filter, fetchProducts]);

  function openNewItem() {
    setEditingItem(null);
    setItemForm({
      name: '',
      genericName: '',
      manufacturer: '',
      form: 'Tablet',
      strength: '',
      hsnCode: '',
      itemGroup: '',
      baseUnit: 'tablet',
      scheduleType: 'NONE',
      initialSku: '',
      initialBarcode: '',
      initialPackLabel: 'Strip of 10',
      initialUnitsPerPack: 10,
      initialCostPerPack: '',
    });
    setItemModalOpen(true);
  }

  function openEditItem(item: Product) {
    setEditingItem(item);
    setItemForm({
      name: item.name,
      genericName: item.genericName ?? '',
      manufacturer: item.manufacturer ?? '',
      form: item.form,
      strength: item.strength ?? '',
      hsnCode: item.hsnCode ?? '',
      itemGroup: item.itemGroup ?? '',
      baseUnit: item.baseUnit,
      scheduleType: item.scheduleType,
      initialSku: '',
      initialBarcode: '',
      initialPackLabel: '',
      initialUnitsPerPack: 1,
      initialCostPerPack: '',
    });
    setItemModalOpen(true);
  }

  async function saveItem(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      if (editingItem) {
        await apiFetch(`/products/${editingItem.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name: itemForm.name,
            genericName: itemForm.genericName,
            manufacturer: itemForm.manufacturer,
            form: itemForm.form,
            strength: itemForm.strength,
            hsnCode: itemForm.hsnCode,
            itemGroup: itemForm.itemGroup,
            baseUnit: itemForm.baseUnit,
          }),
        });
      } else {
        await apiFetch('/products', {
          method: 'POST',
          body: JSON.stringify({
            name: itemForm.name,
            genericName: itemForm.genericName,
            manufacturer: itemForm.manufacturer,
            form: itemForm.form,
            strength: itemForm.strength,
            hsnCode: itemForm.hsnCode,
            itemGroup: itemForm.itemGroup,
            baseUnit: itemForm.baseUnit,
            scheduleType: itemForm.scheduleType,
            variants: [
              {
                sku: itemForm.initialSku,
                barcode: itemForm.initialBarcode,
                packLabel: itemForm.initialPackLabel,
                unitsPerPack: Number(itemForm.initialUnitsPerPack),
                defaultCostPerPack: itemForm.initialCostPerPack || null,
                isDefaultPack: true,
              },
            ],
          }),
        });
      }
      setItemModalOpen(false);
      await fetchProducts(search, filter);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save item');
    }
  }

  async function toggleDiscontinued(item: Product) {
    setError(null);
    try {
      await apiFetch(`/products/${item.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isDiscontinued: !item.isDiscontinued }),
      });
      await fetchProducts(search, filter);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update item status');
    }
  }

  async function changeSchedule(item: Product, scheduleType: ScheduleType) {
    setError(null);
    try {
      await apiFetch(`/products/${item.id}/schedule`, {
        method: 'PATCH',
        body: JSON.stringify({ scheduleType }),
      });
      await fetchProducts(search, filter);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Only a Pharmacist can update Schedule H');
    }
  }

  async function refreshPacksItem(productId: string) {
    const res = await apiFetch<{ product: Product }>(`/products/${productId}`);
    setPacksItem(res.product);
    await fetchProducts(search, filter);
  }

  async function addVariant(e: React.FormEvent) {
    e.preventDefault();
    if (!packsItem) return;
    setError(null);
    try {
      await apiFetch(`/products/${packsItem.id}/variants`, {
        method: 'POST',
        body: JSON.stringify({
          sku: newVariantForm.sku,
          barcode: newVariantForm.barcode,
          packLabel: newVariantForm.packLabel,
          unitsPerPack: Number(newVariantForm.unitsPerPack),
          defaultCostPerPack: newVariantForm.defaultCostPerPack || null,
          mrpPerPack: newVariantForm.mrpPerPack || null,
        }),
      });
      setNewVariantForm({
        sku: '',
        barcode: '',
        packLabel: '',
        unitsPerPack: 1,
        defaultCostPerPack: '',
        mrpPerPack: '',
      });
      await refreshPacksItem(packsItem.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to add pack variant');
    }
  }

  async function toggleVariant(v: ProductVariant) {
    if (!packsItem) return;
    setError(null);
    try {
      await apiFetch(`/products/${packsItem.id}/variants/${v.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !v.isActive }),
      });
      await refreshPacksItem(packsItem.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update variant');
    }
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="card" style={{ display: 'grid', gap: 14 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div>
            <h1 style={{ margin: 0, fontSize: '1.3rem' }}>Item Master</h1>
            <div style={{ fontSize: '0.86rem', color: 'var(--muted)' }}>
              {total} items • Search by name, generic name, SKU or barcode
              {latencyMs !== null && ` • ${latencyMs} ms`}
            </div>
          </div>

          {canEditItems && (
            <button type="button" className="btn btn-primary" onClick={openNewItem}>
              <Plus size={18} />
              Add Item
            </button>
          )}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: '1 1 320px' }}>
            <Search
              size={18}
              color="var(--muted)"
              style={{ position: 'absolute', left: 12, top: 13 }}
            />
            <input
              type="search"
              className="input"
              style={{ paddingLeft: 38 }}
              aria-label="Search items"
              placeholder="Type medicine name, generic name, SKU or scan barcode..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="nav-tabs">
            {(
              [
                ['all', 'All'],
                ['active', 'Active'],
                ['schedule_h', 'Schedule H'],
                ['discontinued', 'Discontinued'],
              ] as Array<[ItemFilter, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                className={`nav-tab ${filter === key ? 'active' : ''}`}
                onClick={() => setFilter(key)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <div className="alert-error">{error}</div>}

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Item & Generic Name</th>
              <th>Form / Unit</th>
              <th>Schedule</th>
              <th>Pack Variants & Barcodes</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} style={{ color: 'var(--muted)' }}>
                  Loading items...
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ color: 'var(--muted)' }}>
                  No matching items found.
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <div style={{ fontWeight: 700 }}>{item.name}</div>
                    <div style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>
                      {item.genericName || 'No generic name'}
                      {item.manufacturer ? ` • ${item.manufacturer}` : ''}
                      {item.hsnCode ? ` • HSN ${item.hsnCode}` : ''}
                    </div>
                  </td>
                  <td>
                    <div>
                      {item.form} {item.strength ?? ''}
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>
                      Base unit: <strong>{item.baseUnit}</strong>
                    </div>
                  </td>
                  <td>
                    {item.scheduleType === 'NONE' ? (
                      <span className="badge badge-gray">OTC / Regular</span>
                    ) : (
                      <span className="badge badge-amber">
                        <ShieldAlert size={13} />
                        {item.scheduleType === 'SCHEDULE_H1' ? 'Sch. H1' : 'Sch. H'}
                      </span>
                    )}
                    {isPharmacist && (
                      <div style={{ marginTop: 6 }}>
                        <select
                          aria-label={`Schedule classification for ${item.name}`}
                          className="select"
                          style={{ minHeight: 34, fontSize: '0.82rem', padding: '4px 8px' }}
                          value={item.scheduleType}
                          onChange={(e) =>
                            void changeSchedule(item, e.target.value as ScheduleType)
                          }
                        >
                          <option value="NONE">Regular</option>
                          <option value="SCHEDULE_H">Schedule H</option>
                          <option value="SCHEDULE_H1">Schedule H1</option>
                        </select>
                      </div>
                    )}
                  </td>
                  <td>
                    <div style={{ display: 'grid', gap: 5 }}>
                      {item.variants.map((v) => (
                        <div
                          key={v.id}
                          style={{
                            fontSize: '0.83rem',
                            opacity: v.isActive ? 1 : 0.55,
                          }}
                        >
                          <strong>{v.packLabel}</strong> ({v.unitsPerPack} {item.baseUnit}
                          {v.unitsPerPack > 1 ? 's' : ''}) • SKU <code>{v.sku}</code>
                          {v.barcode ? ` • ${v.barcode}` : ' • No barcode'}
                        </div>
                      ))}
                    </div>
                  </td>
                  <td>
                    <span className={`badge ${item.isDiscontinued ? 'badge-red' : 'badge-green'}`}>
                      {item.isDiscontinued ? 'Discontinued' : 'Active'}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setPacksItem(item)}
                      >
                        <Layers size={14} />
                        Packs ({item.variants.length})
                      </button>
                      {canEditItems && (
                        <>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => openEditItem(item)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className={`btn btn-sm ${
                              item.isDiscontinued ? 'btn-secondary' : 'btn-danger'
                            }`}
                            onClick={() => void toggleDiscontinued(item)}
                          >
                            {item.isDiscontinued ? 'Restore' : 'Discontinue'}
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {itemModalOpen && (
        <Modal
          title={editingItem ? 'Edit Item' : 'Add New Item'}
          onClose={() => setItemModalOpen(false)}
        >
          <form onSubmit={saveItem} style={{ display: 'grid', gap: 12 }}>
            <div className="form-grid">
              <div className="field">
                <label>Item Name</label>
                <input
                  className="input"
                  required
                  value={itemForm.name}
                  onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Generic Name</label>
                <input
                  className="input"
                  value={itemForm.genericName}
                  onChange={(e) => setItemForm({ ...itemForm, genericName: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Manufacturer</label>
                <input
                  className="input"
                  value={itemForm.manufacturer}
                  onChange={(e) => setItemForm({ ...itemForm, manufacturer: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Form</label>
                <input
                  className="input"
                  required
                  placeholder="Tablet / Capsule / Syrup"
                  value={itemForm.form}
                  onChange={(e) => setItemForm({ ...itemForm, form: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Strength</label>
                <input
                  className="input"
                  placeholder="500mg"
                  value={itemForm.strength}
                  onChange={(e) => setItemForm({ ...itemForm, strength: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Smallest Sold Unit</label>
                <input
                  className="input"
                  required
                  placeholder="tablet / bottle / sachet"
                  value={itemForm.baseUnit}
                  onChange={(e) => setItemForm({ ...itemForm, baseUnit: e.target.value })}
                />
              </div>
              <div className="field">
                <label>HSN Code</label>
                <input
                  className="input"
                  value={itemForm.hsnCode}
                  onChange={(e) => setItemForm({ ...itemForm, hsnCode: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Item Group</label>
                <input
                  className="input"
                  placeholder="Analgesics / Antibiotics"
                  value={itemForm.itemGroup}
                  onChange={(e) => setItemForm({ ...itemForm, itemGroup: e.target.value })}
                />
              </div>
            </div>

            {!editingItem && (
              <div style={{ paddingTop: 10, borderTop: '1px solid var(--border)', display: 'grid', gap: 12 }}>
                <div style={{ fontWeight: 700 }}>Initial Pack Variant</div>
                <div className="form-grid">
                  <div className="field">
                    <label>SKU / Internal Code</label>
                    <input
                      className="input"
                      required
                      placeholder="PARA-500-10S"
                      value={itemForm.initialSku}
                      onChange={(e) => setItemForm({ ...itemForm, initialSku: e.target.value })}
                    />
                  </div>
                  <div className="field">
                    <label>Barcode (Optional)</label>
                    <input
                      className="input"
                      placeholder="8901234500017"
                      value={itemForm.initialBarcode}
                      onChange={(e) =>
                        setItemForm({ ...itemForm, initialBarcode: e.target.value })
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Pack Label</label>
                    <input
                      className="input"
                      required
                      placeholder="Strip of 10"
                      value={itemForm.initialPackLabel}
                      onChange={(e) =>
                        setItemForm({ ...itemForm, initialPackLabel: e.target.value })
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Units per Pack</label>
                    <input
                      type="number"
                      min={1}
                      className="input"
                      required
                      value={itemForm.initialUnitsPerPack}
                      onChange={(e) =>
                        setItemForm({
                          ...itemForm,
                          initialUnitsPerPack: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setItemModalOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Save Item
              </button>
            </div>
          </form>
        </Modal>
      )}

      {packsItem && (
        <Modal
          title={`Pack Variants — ${packsItem.name}`}
          onClose={() => setPacksItem(null)}
        >
          <div style={{ display: 'grid', gap: 14 }}>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Pack</th>
                    <th>SKU</th>
                    <th>Barcode</th>
                    <th>Units</th>
                    <th>Status</th>
                    {canEditItems && <th>Action</th>}
                  </tr>
                </thead>
                <tbody>
                  {packsItem.variants.map((v) => (
                    <tr key={v.id}>
                      <td><strong>{v.packLabel}</strong></td>
                      <td><code>{v.sku}</code></td>
                      <td>{v.barcode ?? '—'}</td>
                      <td>{v.unitsPerPack} {packsItem.baseUnit}</td>
                      <td>
                        <span className={`badge ${v.isActive ? 'badge-green' : 'badge-red'}`}>
                          {v.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      {canEditItems && (
                        <td>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => void toggleVariant(v)}
                          >
                            {v.isActive ? 'Disable' : 'Enable'}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {canEditItems && (
              <form
                onSubmit={addVariant}
                style={{ paddingTop: 12, borderTop: '1px solid var(--border)', display: 'grid', gap: 10 }}
              >
                <div style={{ fontWeight: 700 }}>Add Another Pack Variant</div>
                <div className="form-grid">
                  <div className="field">
                    <label>SKU</label>
                    <input
                      className="input"
                      required
                      placeholder="PARA-500-100B"
                      value={newVariantForm.sku}
                      onChange={(e) =>
                        setNewVariantForm({ ...newVariantForm, sku: e.target.value })
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Barcode (Optional)</label>
                    <input
                      className="input"
                      value={newVariantForm.barcode}
                      onChange={(e) =>
                        setNewVariantForm({ ...newVariantForm, barcode: e.target.value })
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Pack Label</label>
                    <input
                      className="input"
                      required
                      placeholder="Box of 100"
                      value={newVariantForm.packLabel}
                      onChange={(e) =>
                        setNewVariantForm({ ...newVariantForm, packLabel: e.target.value })
                      }
                    />
                  </div>
                  <div className="field">
                    <label>Units per Pack</label>
                    <input
                      type="number"
                      min={1}
                      className="input"
                      required
                      value={newVariantForm.unitsPerPack}
                      onChange={(e) =>
                        setNewVariantForm({
                          ...newVariantForm,
                          unitsPerPack: Number(e.target.value),
                        })
                      }
                    />
                  </div>
                </div>
                <div>
                  <button type="submit" className="btn btn-primary">
                    <Plus size={16} />
                    Add Pack Variant
                  </button>
                </div>
              </form>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
