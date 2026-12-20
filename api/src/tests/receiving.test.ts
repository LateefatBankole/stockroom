import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MovementType, PurchaseOrderStatus, UserRole } from '@prisma/client';

const mock = vi.hoisted(() => {
  const suppliers: any[] = [];
  const purchaseOrders: any[] = [];
  const poLines: any[] = [];
  const receipts: any[] = [];
  const receiptLines: any[] = [];
  const batches: any[] = [];
  const movements: any[] = [];
  let seq = 1;
  const nextId = (prefix: string) => `${prefix}_${seq++}`;

  const sites = [
    { id: 'site_wh', companyId: 'c1', isActive: true },
    { id: 'site_st1', companyId: 'c1', isActive: true },
    { id: 'site_c2', companyId: 'c2', isActive: true },
  ];
  const variants = [
    { id: 'var_1', companyId: 'c1', isActive: true, defaultCostPerPack: 45 },
    { id: 'var_c2', companyId: 'c2', isActive: true, defaultCostPerPack: 50 },
  ];

  const tx = {
    purchaseOrder: {
      findFirst: vi.fn(async (a: any) => {
        const po = purchaseOrders.find(
          (p) => p.id === a.where.id && p.companyId === a.where.companyId,
        );
        if (!po) return null;
        return { ...po, lines: poLines.filter((l) => l.purchaseOrderId === po.id) };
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
            b.productVariantId === a.where.productVariantId &&
            b.batchNo === a.where.batchNo,
        ) ?? null),
      create: vi.fn(async (a: any) => {
        const row = { id: nextId('batch'), receivedAt: new Date(), createdAt: new Date(), ...a.data };
        batches.push(row);
        return row;
      }),
    },
    stockMovement: {
      create: vi.fn(async (a: any) => {
        const row = { id: nextId('mov'), createdAt: new Date(), ...a.data };
        movements.push(row);
        return row;
      }),
    },
    $executeRaw: vi.fn(async () => 1),
  };

  const prisma = {
    $transaction: vi.fn(async (fn: any) => fn(tx)),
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
      seq = 1;
    },
    suppliers,
    purchaseOrders,
    poLines,
    receipts,
    batches,
    movements,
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
      quantity: 40,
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
});
