import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MovementType, PurchaseOrderStatus, RecallStatus, UserRole } from '@prisma/client';

const mock = vi.hoisted(() => {
  const suppliers: any[] = [];
  const purchaseOrders: any[] = [];
  const poLines: any[] = [];
  const receipts: any[] = [];
  const receiptLines: any[] = [];
  const batches: any[] = [];
  const movements: any[] = [];
  const recalls: any[] = [];
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}_${seq++}`;

  const sites = [
    { id: 'site_wh', companyId: 'c1', isActive: true },
    { id: 'site_st1', companyId: 'c1', isActive: true },
    { id: 'site_c2', companyId: 'c2', isActive: true },
  ];
  const variants = [
    { id: 'var_1', companyId: 'c1', productId: 'prod_1', isActive: true, unitsPerPack: 10, defaultCostPerPack: 45 },
    { id: 'var_2', companyId: 'c1', productId: 'prod_1', isActive: true, unitsPerPack: 20, defaultCostPerPack: 85 },
    { id: 'var_c2', companyId: 'c2', productId: 'prod_c2', isActive: true, unitsPerPack: 1, defaultCostPerPack: 50 },
  ];

  // Per-key async lock queue to simulate pg_advisory_xact_lock in parallel tests.
  const activeLocks = new Map<string, Promise<void>>();
  const lockResolvers = new Map<string, () => void>();

  function createTx(heldLocks: Set<string>) {
    return {
      site: {
        findFirst: vi.fn(async (a: any) =>
          sites.find((s) => s.id === a.where.id && s.companyId === a.where.companyId && s.isActive) ?? null),
      },
      purchaseOrder: {
        findFirst: vi.fn(async (a: any) => {
          // Yield a microtask so concurrent callers without a lock would interleave.
          await Promise.resolve();
          const po = purchaseOrders.find(
            (p) => p.id === a.where.id && p.companyId === a.where.companyId,
          );
          if (!po) return null;
          return {
            ...po,
            lines: poLines
              .filter((l) => l.purchaseOrderId === po.id)
              .map((l) => ({
                ...l,
                productVariant: variants.find((v) => v.id === l.productVariantId)!,
              })),
          };
        }),
        update: vi.fn(async (a: any) => {
          const po = purchaseOrders.find((p) => p.id === a.where.id)!;
          Object.assign(po, a.data);
          return po;
        }),
      },
      purchaseOrderLine: {
        update: vi.fn(async (a: any) => {
          const line = poLines.find((l) => l.id === a.where.id)!;
          Object.assign(line, a.data);
          return line;
        }),
      },
      receipt: {
        create: vi.fn(async (a: any) => {
          const row = { id: nextId('rcp'), receivedAt: new Date(), createdAt: new Date(), ...a.data };
          receipts.push(row);
          return row;
        }),
      },
      receiptLine: {
        create: vi.fn(async (a: any) => {
          const row = { id: nextId('rline'), createdAt: new Date(), ...a.data };
          receiptLines.push(row);
          return row;
        }),
      },
      batch: {
        findFirst: vi.fn(async (a: any) =>
          batches.find(
            (b) =>
              b.companyId === a.where.companyId &&
              (!a.where.id || b.id === a.where.id) &&
              (!a.where.productVariantId || b.productVariantId === a.where.productVariantId) &&
              (!a.where.batchNo || b.batchNo === a.where.batchNo),
          ) ?? null),
        create: vi.fn(async (a: any) => {
          const row = {
            id: nextId('batch'),
            blockedAt: null,
            blockReason: null,
            receivedAt: new Date(),
            createdAt: new Date(),
            ...a.data,
          };
          batches.push(row);
          return row;
        }),
      },
      recall: {
        findFirst: vi.fn(async (a: any) => {
          const matches = recalls.filter(
            (r) =>
              r.companyId === a.where.companyId &&
              r.productId === a.where.productId &&
              r.batchNo === a.where.batchNo &&
              (!a.where.status || r.status === a.where.status),
          );
          if (matches.length === 0) return null;
          matches.sort((x, y) => y.createdAt.getTime() - x.createdAt.getTime());
          return matches[0];
        }),
      },
      stockMovement: {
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
      $executeRaw: vi.fn(async (_strings: any, key: string) => {
        if (!heldLocks.has(key)) {
          while (activeLocks.has(key)) {
            await activeLocks.get(key);
          }
          let release!: () => void;
          const p = new Promise<void>((res) => {
            release = res;
          });
          activeLocks.set(key, p);
          lockResolvers.set(key, release);
          heldLocks.add(key);
        }
        return 1;
      }),
    };
  }

  const prisma = {
    $transaction: vi.fn(async (fn: any) => {
      const heldLocks = new Set<string>();
      const tx = createTx(heldLocks);
      try {
        return await fn(tx);
      } finally {
        for (const key of heldLocks) {
          const release = lockResolvers.get(key);
          activeLocks.delete(key);
          lockResolvers.delete(key);
          release?.();
        }
      }
    }),
    supplier: {
      findFirst: vi.fn(async (a: any) =>
        suppliers.find(
          (s) =>
            s.companyId === a.where.companyId &&
            (!a.where.id || s.id === a.where.id) &&
            (!a.where.code || s.code === a.where.code) &&
            (a.where.isActive === undefined || s.isActive === a.where.isActive),
        ) ?? null),
      findMany: vi.fn(async (a: any) =>
        suppliers.filter((s) => s.companyId === a.where.companyId && s.isActive)),
      create: vi.fn(async (a: any) => {
        const row = { id: nextId('sup'), isActive: true, createdAt: new Date(), updatedAt: new Date(), ...a.data };
        suppliers.push(row);
        return row;
      }),
    },
    site: {
      findFirst: vi.fn(async (a: any) =>
        sites.find((s) => s.id === a.where.id && s.companyId === a.where.companyId && s.isActive) ?? null),
    },
    productVariant: {
      findMany: vi.fn(async (a: any) =>
        variants.filter((v) => v.companyId === a.where.companyId && a.where.id.in.includes(v.id))),
    },
    purchaseOrder: {
      create: vi.fn(async (a: any) => {
        const poId = nextId('po');
        const po = {
          id: poId,
          companyId: a.data.companyId,
          poNumber: a.data.poNumber,
          supplierId: a.data.supplierId,
          siteId: a.data.siteId,
          status: a.data.status,
          notes: a.data.notes,
          createdById: a.data.createdById,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        purchaseOrders.push(po);
        const createdLines = a.data.lines.create.map((l: any) => {
          const line = {
            id: nextId('pol'),
            companyId: l.companyId,
            purchaseOrderId: poId,
            productVariantId: l.productVariantId,
            orderedQty: l.orderedQty,
            receivedQty: 0,
            unitCostPerPack: l.unitCostPerPack,
          };
          poLines.push(line);
          return line;
        });
        return { ...po, lines: createdLines };
      }),
      findFirst: vi.fn(async (a: any) => {
        const po = purchaseOrders.find(
          (p) => p.id === a.where.id && p.companyId === a.where.companyId,
        );
        if (!po) return null;
        return { ...po, lines: poLines.filter((l) => l.purchaseOrderId === po.id) };
      }),
      findMany: vi.fn(async (a: any) =>
        purchaseOrders.filter((p) => p.companyId === a.where.companyId)),
    },
  };

  return {
    prisma,
    reset() {
      suppliers.length = 0;
      purchaseOrders.length = 0;
      poLines.length = 0;
      receipts.length = 0;
      receiptLines.length = 0;
      batches.length = 0;
      movements.length = 0;
      recalls.length = 0;
      seq = 1;
    },
    suppliers,
    purchaseOrders,
    poLines,
    receipts,
    batches,
    movements,
    recalls,
  };
});

vi.mock('../lib/prisma', () => ({ prisma: mock.prisma }));

import {
  createPurchaseOrder,
  createSupplier,
  getPurchaseOrder,
  parseExpiryDate,
  receiveAgainstPurchaseOrder,
} from '../modules/receiving/receiving.service';

const whActor = {
  id: 'u_wh',
  companyId: 'c1',
  role: UserRole.WAREHOUSE_MANAGER,
  siteIds: ['site_wh'],
};

describe('receiving module', () => {
  beforeEach(() => {
    mock.reset();
  });

  it('parses month-only expiry dates as the last day of that month (Rule 2)', () => {
    expect(parseExpiryDate('2027-02').toISOString().slice(0, 10)).toBe('2027-02-28');
    expect(parseExpiryDate('03/27').toISOString().slice(0, 10)).toBe('2027-03-31');
    expect(parseExpiryDate('2028-02').toISOString().slice(0, 10)).toBe('2028-02-29');
  });

  it('supports partial deliveries and transitions PO from OPEN -> PARTIALLY_RECEIVED -> RECEIVED (R14, R15)', async () => {
    const supplier = await createSupplier('c1', { code: 'SUP-01', name: 'Cipla Distributors' });
    const po = await createPurchaseOrder(whActor, {
      supplierId: supplier.id,
      siteId: 'site_wh',
      lines: [{ productVariantId: 'var_1', orderedQty: 100 }],
    });
    const lineId = po.lines[0].id;

    const r1 = await receiveAgainstPurchaseOrder(whActor, {
      purchaseOrderId: po.id,
      supplierInvoiceNo: 'INV-101',
      lines: [{ purchaseOrderLineId: lineId, quantityReceived: 40, batchNo: 'B100', expiryDate: '2027-06' }],
    });
    expect(r1.purchaseOrderStatus).toBe(PurchaseOrderStatus.PARTIALLY_RECEIVED);
    expect(mock.movements).toHaveLength(1);
    expect(mock.movements[0]).toMatchObject({
      type: MovementType.RECEIPT,
      quantity: 400, // 40 packs * 10 unitsPerPack (BRD Rule 1)
      siteId: 'site_wh',
      actorId: 'u_wh',
    });

    const r2 = await receiveAgainstPurchaseOrder(whActor, {
      purchaseOrderId: po.id,
      supplierInvoiceNo: 'INV-102',
      lines: [{ purchaseOrderLineId: lineId, quantityReceived: 60, batchNo: 'B101', expiryDate: '2027-09' }],
    });
    expect(r2.purchaseOrderStatus).toBe(PurchaseOrderStatus.RECEIVED);
    expect(mock.movements).toHaveLength(2);
    expect(mock.movements[1].quantity).toBe(600);
  });

  it('refuses receiving more than the ordered quantity (R16, Acceptance #5)', async () => {
    const supplier = await createSupplier('c1', { code: 'SUP-01', name: 'Cipla Distributors' });
    const po = await createPurchaseOrder(whActor, {
      supplierId: supplier.id,
      siteId: 'site_wh',
      lines: [{ productVariantId: 'var_1', orderedQty: 5 }],
    });
    const lineId = po.lines[0].id;

    const part = await receiveAgainstPurchaseOrder(whActor, {
      purchaseOrderId: po.id,
      lines: [{ purchaseOrderLineId: lineId, quantityReceived: 3, batchNo: 'B100', expiryDate: '2027-06' }],
    });
    expect(part.poLines[0]).toMatchObject({ orderedQty: 5, receivedQty: 3, openQty: 2 });

    const updatedPo = await getPurchaseOrder('c1', po.id);
    expect(updatedPo.lines[0].openQty).toBe(2);

    await expect(
      receiveAgainstPurchaseOrder(whActor, {
        purchaseOrderId: po.id,
        lines: [{ purchaseOrderLineId: lineId, quantityReceived: 3, batchNo: 'B101', expiryDate: '2027-06' }],
      }),
    ).rejects.toThrow('Cannot receive more than ordered quantity');
  });

  it('enforces site access (R2) and multi-company 404 isolation (D-02)', async () => {
    const supplier = await createSupplier('c1', { code: 'SUP-01', name: 'Cipla Distributors' });
    const adminActor = { id: 'u_admin', companyId: 'c1', role: UserRole.ADMINISTRATOR, siteIds: [] };
    const po = await createPurchaseOrder(adminActor, {
      supplierId: supplier.id,
      siteId: 'site_st1',
      lines: [{ productVariantId: 'var_1', orderedQty: 20 }],
    });

    await expect(
      receiveAgainstPurchaseOrder(whActor, {
        purchaseOrderId: po.id,
        lines: [{ purchaseOrderLineId: po.lines[0].id, quantityReceived: 10, batchNo: 'B1', expiryDate: '2027-06' }],
      }),
    ).rejects.toThrow('assigned site');

    await expect(getPurchaseOrder('c2', po.id)).rejects.toThrow('Purchase order not found');
  });

  it('prevents parallel receipts from racing past the last open quantity (Acceptance #5)', async () => {
    const supplier = await createSupplier('c1', { code: 'SUP-01', name: 'Cipla Distributors' });
    const po = await createPurchaseOrder(whActor, {
      supplierId: supplier.id,
      siteId: 'site_wh',
      lines: [{ productVariantId: 'var_1', orderedQty: 5 }],
    });
    const lineId = po.lines[0].id;

    await receiveAgainstPurchaseOrder(whActor, {
      purchaseOrderId: po.id,
      lines: [{ purchaseOrderLineId: lineId, quantityReceived: 4, batchNo: 'B1', expiryDate: '2027-06' }],
    });

    const results = await Promise.allSettled([
      receiveAgainstPurchaseOrder(whActor, {
        purchaseOrderId: po.id,
        lines: [{ purchaseOrderLineId: lineId, quantityReceived: 1, batchNo: 'B2', expiryDate: '2027-06' }],
      }),
      receiveAgainstPurchaseOrder(whActor, {
        purchaseOrderId: po.id,
        lines: [{ purchaseOrderLineId: lineId, quantityReceived: 1, batchNo: 'B3', expiryDate: '2027-06' }],
      }),
    ]);

    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(mock.poLines[0].receivedQty).toBe(5);
    expect(mock.movements.reduce((s, m) => s + m.quantity, 0)).toBe(50);
  });

  it('refuses reusing a batch number with a different expiry date', async () => {
    const supplier = await createSupplier('c1', { code: 'SUP-01', name: 'Cipla Distributors' });
    const po = await createPurchaseOrder(whActor, {
      supplierId: supplier.id,
      siteId: 'site_wh',
      lines: [{ productVariantId: 'var_1', orderedQty: 10 }],
    });
    const lineId = po.lines[0].id;

    await receiveAgainstPurchaseOrder(whActor, {
      purchaseOrderId: po.id,
      lines: [{ purchaseOrderLineId: lineId, quantityReceived: 4, batchNo: 'B100', expiryDate: '2027-06' }],
    });

    await expect(
      receiveAgainstPurchaseOrder(whActor, {
        purchaseOrderId: po.id,
        lines: [{ purchaseOrderLineId: lineId, quantityReceived: 2, batchNo: 'B100', expiryDate: '2027-12' }],
      }),
    ).rejects.toThrow('already exists with expiry');
  });

  it('refuses receiving an already-expired batch (R29)', async () => {
    const supplier = await createSupplier('c1', { code: 'SUP-01', name: 'Cipla Distributors' });
    const po = await createPurchaseOrder(whActor, {
      supplierId: supplier.id,
      siteId: 'site_wh',
      lines: [{ productVariantId: 'var_1', orderedQty: 5 }],
    });

    await expect(
      receiveAgainstPurchaseOrder(whActor, {
        purchaseOrderId: po.id,
        lines: [{ purchaseOrderLineId: po.lines[0].id, quantityReceived: 1, batchNo: 'B-OLD', expiryDate: '2020-01' }],
      }),
    ).rejects.toThrow('Cannot receive already-expired batch');
  });

  it('allows receiving into a batch that is already blocked by a recall', async () => {
    const blockedAt = new Date('2026-12-20T00:00:00Z');
    mock.batches.push({
      id: 'batch_blocked',
      companyId: 'c1',
      productVariantId: 'var_1',
      batchNo: 'B-REC-1',
      expiryDate: new Date('2027-06-30T00:00:00Z'),
      costPerPack: 45,
      blockedAt,
      blockReason: 'Contamination reported',
      receivedAt: new Date('2026-12-01T00:00:00Z'),
      createdAt: new Date('2026-12-01T00:00:00Z'),
    });

    const supplier = await createSupplier('c1', { code: 'SUP-01', name: 'Cipla Distributors' });
    const po = await createPurchaseOrder(whActor, {
      supplierId: supplier.id,
      siteId: 'site_wh',
      lines: [{ productVariantId: 'var_1', orderedQty: 10 }],
    });

    const receipt = await receiveAgainstPurchaseOrder(whActor, {
      purchaseOrderId: po.id,
      lines: [{ purchaseOrderLineId: po.lines[0].id, quantityReceived: 4, batchNo: 'B-REC-1', expiryDate: '2027-06' }],
    });

    expect(receipt.lines).toHaveLength(1);
    expect(receipt.lines[0].batchId).toBe('batch_blocked');
    expect(mock.movements).toHaveLength(1);
    expect(mock.movements[0]).toMatchObject({
      type: MovementType.RECEIPT,
      batchId: 'batch_blocked',
      quantity: 40,
    });
    expect(mock.batches[0].blockedAt).toEqual(blockedAt);
    expect(mock.batches[0].blockReason).toBe('Contamination reported');
  });

  it('marks a newly created batch row as blocked when an active recall exists for that product and batchNo', async () => {
    mock.recalls.push({
      id: 'rec_1',
      companyId: 'c1',
      productId: 'prod_1',
      batchNo: 'B-REC-2',
      status: RecallStatus.ACTIVE,
      reason: 'CDSCO Class I recall',
      createdAt: new Date('2026-12-20T00:00:00Z'),
    });

    const supplier = await createSupplier('c1', { code: 'SUP-01', name: 'Cipla Distributors' });
    const po = await createPurchaseOrder(whActor, {
      supplierId: supplier.id,
      siteId: 'site_wh',
      lines: [{ productVariantId: 'var_2', orderedQty: 5 }],
    });

    const receipt = await receiveAgainstPurchaseOrder(whActor, {
      purchaseOrderId: po.id,
      lines: [{ purchaseOrderLineId: po.lines[0].id, quantityReceived: 3, batchNo: 'B-REC-2', expiryDate: '2027-08' }],
    });

    expect(receipt.lines).toHaveLength(1);
    expect(mock.batches).toHaveLength(1);
    expect(mock.batches[0].productVariantId).toBe('var_2');
    expect(mock.batches[0].batchNo).toBe('B-REC-2');
    expect(mock.batches[0].blockedAt).toBeInstanceOf(Date);
    expect(mock.batches[0].blockReason).toBe('CDSCO Class I recall');
    expect(mock.movements).toHaveLength(1);
    expect(mock.movements[0].quantity).toBe(60);
  });
});
