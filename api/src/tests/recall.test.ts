import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MovementType, RecallActionType, RecallStatus, UserRole } from '@prisma/client';

const mock = vi.hoisted(() => {
  const sites = [
    { id: 'site_satpur', companyId: 'c1', code: 'WH-SATPUR', name: 'Satpur Central Warehouse', type: 'WAREHOUSE', isActive: true },
    { id: 'site_college', companyId: 'c1', code: 'ST-COLLEGE', name: 'College Road Pharmacy', type: 'STORE', isActive: true },
    { id: 'site_cidco', companyId: 'c1', code: 'ST-CIDCO', name: 'CIDCO Pharmacy', type: 'STORE', isActive: true },
    { id: 'site_c2', companyId: 'c2', code: 'WH-SATPUR', name: 'Other Company WH', type: 'WAREHOUSE', isActive: true },
  ];

  const products = [
    { id: 'prod_panto', companyId: 'c1', name: 'Pantoprazole 40mg', baseUnit: 'tablet' },
    { id: 'prod_c2', companyId: 'c2', name: 'Other Product', baseUnit: 'tablet' },
  ];

  const variants = [
    { id: 'var_strip10', companyId: 'c1', productId: 'prod_panto', sku: 'PAN-10', packLabel: 'Strip of 10', unitsPerPack: 10 },
    { id: 'var_box100', companyId: 'c1', productId: 'prod_panto', sku: 'PAN-100', packLabel: 'Box of 100', unitsPerPack: 100 },
  ];

  const suppliers = [
    { id: 'sup_1', companyId: 'c1', code: 'SUP-01', name: 'Cipla Distributors', isActive: true },
  ];

  const users = [
    { id: 'u_admin', fullName: 'Meera Kulkarni', role: 'ADMINISTRATOR' },
    { id: 'u_ho_pharm', fullName: 'Satpur Pharmacist', role: 'PHARMACIST' },
    { id: 'u_store_pharm', fullName: 'College Pharmacist', role: 'PHARMACIST' },
    { id: 'u_store_mgr', fullName: 'College Manager', role: 'STORE_MANAGER' },
  ];

  const batches: any[] = [];
  const recalls: any[] = [];
  const dispositions: any[] = [];
  const movements: any[] = [];
  const inTransitLines: any[] = [];
  let seq = 1;
  const nextId = (p: string) => `${p}_${seq++}`;

  const matchIn = (cond: any, val: any) =>
    cond === undefined
      ? true
      : cond !== null && typeof cond === 'object' && 'in' in cond
        ? cond.in.includes(val)
        : cond === val;

  const db: any = {
    $executeRaw: vi.fn(async () => 1),
    $transaction: vi.fn(async (fn: any) => fn(db)),
    site: {
      findFirst: vi.fn(async (a: any) => {
        return (
          sites.find(
            (s) =>
              s.companyId === a.where.companyId &&
              matchIn(a.where.id, s.id) &&
              (a.where.code === undefined || s.code === a.where.code) &&
              (a.where.isActive === undefined || s.isActive === a.where.isActive),
          ) ?? null
        );
      }),
      findMany: vi.fn(async (a: any) =>
        sites.filter((s) => s.companyId === a.where.companyId && matchIn(a.where.id, s.id)),
      ),
    },
    product: {
      findFirst: vi.fn(async (a: any) =>
        products.find((p) => p.id === a.where.id && p.companyId === a.where.companyId) ?? null,
      ),
    },
    supplier: {
      findFirst: vi.fn(async (a: any) =>
        suppliers.find(
          (s) =>
            s.id === a.where.id &&
            s.companyId === a.where.companyId &&
            (a.where.isActive === undefined || s.isActive === a.where.isActive),
        ) ?? null,
      ),
    },
    batch: {
      findFirst: vi.fn(async (a: any) => {
        return (
          batches.find((b) => {
            if (a.where.id && b.id !== a.where.id) return false;
            if (a.where.companyId && b.companyId !== a.where.companyId) return false;
            if (a.where.batchNo && b.batchNo !== a.where.batchNo) return false;
            if (a.where.productVariant?.productId) {
              const v = variants.find((x) => x.id === b.productVariantId);
              if (!v || v.productId !== a.where.productVariant.productId) return false;
            }
            return true;
          }) ?? null
        );
      }),
      findMany: vi.fn(async (a: any) => {
        const res = batches.filter((b) => {
          if (a.where.companyId && b.companyId !== a.where.companyId) return false;
          if (a.where.batchNo && b.batchNo !== a.where.batchNo) return false;
          if (a.where.productVariant?.productId) {
            const v = variants.find((x) => x.id === b.productVariantId);
            if (!v || v.productId !== a.where.productVariant.productId) return false;
          }
          return true;
        });
        return res.map((b) => ({
          ...b,
          productVariant: variants.find((v) => v.id === b.productVariantId),
        }));
      }),
      updateMany: vi.fn(async (a: any) => {
        let count = 0;
        for (const b of batches) {
          if (b.companyId === a.where.companyId && matchIn(a.where.id, b.id)) {
            Object.assign(b, a.data);
            count++;
          }
        }
        return { count };
      }),
    },
    recall: {
      create: vi.fn(async (a: any) => {
        const row = { id: nextId('rec'), createdAt: new Date(), liftedAt: null, liftedById: null, liftReason: null, ...a.data };
        recalls.push(row);
        return row;
      }),
      findFirst: vi.fn(async (a: any) => {
        const found = recalls.find((r) => {
          if (a.where.id && typeof a.where.id === 'string' && r.id !== a.where.id) return false;
          if (a.where.id && typeof a.where.id === 'object' && 'not' in a.where.id && r.id === a.where.id.not) return false;
          if (a.where.companyId && r.companyId !== a.where.companyId) return false;
          if (a.where.productId && r.productId !== a.where.productId) return false;
          if (a.where.batchNo && r.batchNo !== a.where.batchNo) return false;
          if (a.where.status && r.status !== a.where.status) return false;
          return true;
        });
        if (!found) return null;
        return {
          ...found,
          product: products.find((p) => p.id === found.productId),
          createdBy: users.find((u) => u.id === found.createdById),
          liftedBy: found.liftedById ? users.find((u) => u.id === found.liftedById) : null,
          dispositions: dispositions.filter((d) => d.recallId === found.id),
        };
      }),
      findMany: vi.fn(async (a: any) =>
        recalls.filter(
          (r) =>
            r.companyId === a.where.companyId &&
            (!a.where.status || r.status === a.where.status) &&
            (!a.where.productId || r.productId === a.where.productId) &&
            (!a.where.batchNo || r.batchNo === a.where.batchNo),
        ),
      ),
      update: vi.fn(async (a: any) => {
        const r = recalls.find((x) => x.id === a.where.id)!;
        Object.assign(r, a.data);
        return r;
      }),
    },
    recallDisposition: {
      create: vi.fn(async (a: any) => {
        const row = { id: nextId('disp'), createdAt: new Date(), ...a.data };
        dispositions.push(row);
        return row;
      }),
    },
    stockMovement: {
      groupBy: vi.fn(async (a: any) => {
        const map = new Map<string, { siteId: string; batchId: string; _sum: { quantity: number } }>();
        for (const m of movements) {
          if (m.companyId !== a.where.companyId) continue;
          if (!matchIn(a.where.batchId, m.batchId)) continue;
          const key = `${m.siteId}:${m.batchId}`;
          const cur = map.get(key) ?? { siteId: m.siteId, batchId: m.batchId, _sum: { quantity: 0 } };
          cur._sum.quantity += m.quantity;
          map.set(key, cur);
        }
        return [...map.values()];
      }),
      aggregate: vi.fn(async (a: any) => {
        const sum = movements
          .filter(
            (m) =>
              m.companyId === a.where.companyId &&
              m.siteId === a.where.siteId &&
              m.batchId === a.where.batchId,
          )
          .reduce((acc, m) => acc + m.quantity, 0);
        return { _sum: { quantity: sum } };
      }),
      create: vi.fn(async (a: any) => {
        const row = { id: nextId('mov'), createdAt: new Date(), ...a.data };
        movements.push(row);
        return row;
      }),
    },
    reset() {
      batches.length = 0;
      recalls.length = 0;
      dispositions.length = 0;
      movements.length = 0;
      inTransitLines.length = 0;
      seq = 1;
    },
  };

  return { db, batches, recalls, dispositions, movements, inTransitLines };
});

vi.mock('../lib/prisma', () => ({ prisma: mock.db }));
vi.mock('../modules/transfers/transfers.service', () => ({
  getInTransit: vi.fn(async () => mock.inTransitLines),
}));

import {
  createRecall,
  disposeRecalledStock,
  getRecall,
  getRecallPullList,
  liftRecall,
} from '../modules/recall/recall.service';
import { postMovement } from '../modules/ledger/ledger.service';

const adminActor = { id: 'u_admin', companyId: 'c1', role: UserRole.ADMINISTRATOR, siteIds: [] };
const satpurPharmacist = {
  id: 'u_ho_pharm',
  companyId: 'c1',
  role: UserRole.PHARMACIST,
  siteIds: ['site_satpur'],
};
const storePharmacist = {
  id: 'u_store_pharm',
  companyId: 'c1',
  role: UserRole.PHARMACIST,
  siteIds: ['site_college'],
};
const collegeManager = {
  id: 'u_store_mgr',
  companyId: 'c1',
  role: UserRole.STORE_MANAGER,
  siteIds: ['site_college'],
};

describe('recall module', () => {
  beforeEach(() => {
    mock.db.reset();
    mock.batches.push(
      {
        id: 'b_strip',
        companyId: 'c1',
        productVariantId: 'var_strip10',
        batchNo: 'PAN-001',
        expiryDate: new Date('2027-06-30'),
        blockedAt: null,
        blockReason: null,
      },
      {
        id: 'b_box',
        companyId: 'c1',
        productVariantId: 'var_box100',
        batchNo: 'PAN-001',
        expiryDate: new Date('2027-06-30'),
        blockedAt: null,
        blockReason: null,
      },
      {
        id: 'b_safe',
        companyId: 'c1',
        productVariantId: 'var_strip10',
        batchNo: 'PAN-999',
        expiryDate: new Date('2027-09-30'),
        blockedAt: null,
        blockReason: null,
      },
    );
  });

  it('restricts entering and lifting recalls to administrators or Satpur warehouse pharmacists', async () => {
    await expect(
      createRecall(storePharmacist, {
        productId: 'prod_panto',
        batchNo: 'PAN-001',
        reason: 'Manufacturer recall',
      }),
    ).rejects.toThrow('head-office pharmacists');

    await expect(
      createRecall(collegeManager, {
        productId: 'prod_panto',
        batchNo: 'PAN-001',
        reason: 'Manufacturer recall',
      }),
    ).rejects.toThrow('head-office pharmacists');

    const created = await createRecall(satpurPharmacist, {
      productId: 'prod_panto',
      batchNo: 'PAN-001',
      reason: 'CDSCO Class II recall',
    });
    expect(created.status).toBe(RecallStatus.ACTIVE);
    expect(created.blockedBatchCount).toBe(2);

    await expect(
      liftRecall(storePharmacist, created.id, { reason: 'Should fail' }),
    ).rejects.toThrow('head-office pharmacists');
  });

  it('matches and blocks every batch with the same batchNo across pack variants and stops ISSUE/TRANSFER_OUT', async () => {
    mock.movements.push({
      id: 'm_init',
      companyId: 'c1',
      siteId: 'site_college',
      productVariantId: 'var_strip10',
      batchId: 'b_strip',
      type: MovementType.RECEIPT,
      quantity: 50,
    });

    const recall = await createRecall(adminActor, {
      productId: 'prod_panto',
      batchNo: 'PAN-001',
      reason: 'Labeling defect',
    });

    expect(recall.blockedBatchIds).toEqual(['b_strip', 'b_box']);
    expect(mock.batches.find((b) => b.id === 'b_strip').blockedAt).toBeInstanceOf(Date);
    expect(mock.batches.find((b) => b.id === 'b_box').blockedAt).toBeInstanceOf(Date);
    expect(mock.batches.find((b) => b.id === 'b_box').blockReason).toBe('Labeling defect');
    expect(mock.batches.find((b) => b.id === 'b_safe').blockedAt).toBeNull();

    await expect(
      postMovement({
        companyId: 'c1',
        actorId: 'u_store_mgr',
        siteId: 'site_college',
        batchId: 'b_strip',
        type: MovementType.ISSUE,
        quantity: -10,
      }),
    ).rejects.toThrow(/recalled or blocked/);
  });

  it('preserves recall history on lift and only clears blockedAt when no other active recall covers the batch', async () => {
    const r1 = await createRecall(adminActor, {
      productId: 'prod_panto',
      batchNo: 'PAN-001',
      reason: 'Reason 1',
    });
    const r2 = await createRecall(satpurPharmacist, {
      productId: 'prod_panto',
      batchNo: 'PAN-001',
      reason: 'Reason 2',
    });

    const lift1 = await liftRecall(adminActor, r1.id, { reason: 'Cleared on first notice' });
    expect(lift1.status).toBe(RecallStatus.LIFTED);
    expect(lift1.liftedById).toBe('u_admin');
    expect(lift1.liftReason).toBe('Cleared on first notice');
    expect(lift1.stillBlockedByOtherRecall).toBe(true);
    expect(lift1.unblockedBatchCount).toBe(0);
    expect(mock.batches.find((b) => b.id === 'b_strip').blockedAt).toBeInstanceOf(Date);
    expect(mock.batches.find((b) => b.id === 'b_strip').blockReason).toBe('Reason 2');

    const lift2 = await liftRecall(satpurPharmacist, r2.id, { reason: 'Lab re-test passed' });
    expect(lift2.stillBlockedByOtherRecall).toBe(false);
    expect(lift2.unblockedBatchCount).toBe(2);
    expect(mock.batches.find((b) => b.id === 'b_strip').blockedAt).toBeNull();
    expect(mock.batches.find((b) => b.id === 'b_box').blockedAt).toBeNull();

    const stored = await getRecall('c1', r1.id);
    expect(stored.status).toBe(RecallStatus.LIFTED);
    expect(stored.liftReason).toBe('Cleared on first notice');
  });

  it('builds a one-page-per-shop pull list with van in-transit stock from getInTransit()', async () => {
    const recall = await createRecall(adminActor, {
      productId: 'prod_panto',
      batchNo: 'PAN-001',
      reason: 'Stability failure',
    });

    mock.movements.push(
      {
        id: 'm1',
        companyId: 'c1',
        siteId: 'site_college',
        batchId: 'b_strip',
        quantity: 30,
      },
      {
        id: 'm2',
        companyId: 'c1',
        siteId: 'site_college',
        batchId: 'b_box',
        quantity: 200,
      },
      {
        id: 'm3',
        companyId: 'c1',
        siteId: 'site_cidco',
        batchId: 'b_strip',
        quantity: 20,
      },
      {
        id: 'm4',
        companyId: 'c1',
        siteId: 'site_cidco',
        batchId: 'b_strip',
        quantity: -20, // zeroed out, should not appear
      },
    );

    mock.inTransitLines.push(
      {
        transferId: 't1',
        transferNo: 'TRF-101',
        fromSiteId: 'site_satpur',
        toSiteId: 'site_cidco',
        dispatchedAt: new Date('2026-12-21T08:00:00Z'),
        batchId: 'b_strip',
        batchNo: 'PAN-001',
        recalled: true,
        blockReason: 'Stability failure',
        expiryDate: new Date('2027-06-30'),
        productVariantId: 'var_strip10',
        quantity: 40,
      },
      {
        transferId: 't2',
        transferNo: 'TRF-102',
        fromSiteId: 'site_satpur',
        toSiteId: 'site_cidco',
        dispatchedAt: new Date('2026-12-21T08:00:00Z'),
        batchId: 'b_safe',
        batchNo: 'PAN-999',
        recalled: false,
        blockReason: null,
        expiryDate: new Date('2027-09-30'),
        productVariantId: 'var_strip10',
        quantity: 50,
      },
    );

    const pullList = await getRecallPullList('c1', recall.id);
    expect(pullList.shops).toHaveLength(1);
    expect(pullList.shops[0]).toMatchObject({
      siteId: 'site_college',
      siteCode: 'ST-COLLEGE',
      totalUnits: 230,
    });
    expect(pullList.shops[0].items).toHaveLength(2);
    expect(pullList.van.totalUnits).toBe(40);
    expect(pullList.van.lines).toHaveLength(1);
    expect(pullList.van.lines[0].batchNo).toBe('PAN-001');
  });

  it('records return-to-supplier and write-off dispositions through the ledger', async () => {
    const recall = await createRecall(adminActor, {
      productId: 'prod_panto',
      batchNo: 'PAN-001',
      reason: 'Damaged seal',
    });

    mock.movements.push({
      id: 'm1',
      companyId: 'c1',
      siteId: 'site_college',
      batchId: 'b_strip',
      quantity: 50,
    });

    const ret = await disposeRecalledStock(collegeManager, recall.id, {
      siteId: 'site_college',
      batchId: 'b_strip',
      action: RecallActionType.RETURN_TO_SUPPLIER,
      quantity: 30,
      supplierId: 'sup_1',
      referenceNo: 'RTV-001',
      reason: 'Returned to Cipla',
    });
    expect(ret.movement.type).toBe(MovementType.RETURN);
    expect(ret.movement.quantity).toBe(-30);
    expect(ret.disposition.action).toBe(RecallActionType.RETURN_TO_SUPPLIER);

    const writeOff = await disposeRecalledStock(collegeManager, recall.id, {
      siteId: 'site_college',
      batchId: 'b_strip',
      action: RecallActionType.WRITE_OFF,
      quantity: 20,
      reason: 'Destroyed at store',
    });
    expect(writeOff.movement.type).toBe(MovementType.ADJUSTMENT);
    expect(writeOff.movement.quantity).toBe(-20);
    expect(writeOff.disposition.action).toBe(RecallActionType.WRITE_OFF);
  });
});
