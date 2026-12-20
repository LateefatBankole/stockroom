import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MovementType } from '@prisma/client';

const mock = vi.hoisted(() => {
  const movements: any[] = [];
  const matches = (m: any, where: any) =>
    (!where.companyId || m.companyId === where.companyId) &&
    (!where.siteId || m.siteId === where.siteId) &&
    (!where.batchId || m.batchId === where.batchId);

  const tx = {
    site: {
      findFirst: vi.fn(async (a: any) =>
        a.where.companyId === 'c1' && a.where.id === 's1' ? { id: 's1' } : null),
    },
    batch: {
      findFirst: vi.fn(async (a: any) =>
        a.where.companyId === 'c1' && a.where.id === 'b1'
          ? { id: 'b1', productVariantId: 'v1' }
          : null),
    },
    stockMovement: {
      findFirst: vi.fn(async (a: any) =>
        movements.find((m) => m.id === a.where.id && m.companyId === a.where.companyId) ?? null),
      aggregate: vi.fn(async (a: any) => {
        const rows = movements.filter((m) => matches(m, a.where));
        return {
          _sum: { quantity: rows.length ? rows.reduce((t, m) => t + m.quantity, 0) : null },
        };
      }),
      create: vi.fn(async (a: any) => {
        const row = { id: `m${movements.length + 1}`, createdAt: new Date(), ...a.data };
        movements.push(row);
        return row;
      }),
    },
    $executeRaw: vi.fn(async () => 1),
  };

  const prisma = {
    $transaction: vi.fn(async (fn: any) => fn(tx)),
    product: {
      findFirst: vi.fn(async (a: any) =>
        a.where.companyId === 'c1' && a.where.id === 'p1' ? { id: 'p1' } : null),
    },
    stockMovement: {
      groupBy: vi.fn(async (a: any) => {
        const groups = new Map<string, any>();
        for (const m of movements.filter((x) => matches(x, a.where))) {
          const key = `${m.siteId}:${m.batchId}`;
          const g = groups.get(key) ?? { siteId: m.siteId, batchId: m.batchId, _sum: { quantity: 0 } };
          g._sum.quantity += m.quantity;
          groups.set(key, g);
        }
        return [...groups.values()];
      }),
    },
    batch: {
      findMany: vi.fn(async () => [
        { id: 'b1', batchNo: 'B1', expiryDate: new Date('2027-12-31'), productVariantId: 'v1' },
      ]),
    },
    site: {
      findMany: vi.fn(async () => [{ id: 's1', code: 'WH', name: 'Warehouse' }]),
    },
  };

  return { movements, prisma };
});

vi.mock('../lib/prisma', () => ({ prisma: mock.prisma }));

import { getStockByProduct, postMovement } from '../modules/ledger/ledger.service';

const base = { companyId: 'c1', actorId: 'u1', siteId: 's1', batchId: 'b1' };

describe('stock movement ledger', () => {
  beforeEach(() => {
    mock.movements.length = 0;
  });

  it('creates movements and stock on hand equals the sum of movements', async () => {
    await postMovement({ ...base, type: MovementType.OPENING, quantity: 100, reason: 'opening' });
    await postMovement({ ...base, type: MovementType.ISSUE, quantity: -30 });
    await postMovement({ ...base, type: MovementType.RECEIPT, quantity: 5 });

    const result = await getStockByProduct('c1', 'p1');
    const sum = mock.movements.reduce((t, m) => t + m.quantity, 0);

    expect(sum).toBe(75);
    expect(result.stock).toHaveLength(1);
    expect(result.stock[0].onHand).toBe(sum);
  });

  it('stores the actor and a timestamp on every movement', async () => {
    const row = await postMovement({ ...base, type: MovementType.OPENING, quantity: 10 });
    expect(row.actorId).toBe('u1');
    expect(row.createdAt).toBeInstanceOf(Date);
  });

  it('refuses stock below zero and records nothing', async () => {
    await postMovement({ ...base, type: MovementType.OPENING, quantity: 10 });
    await expect(
      postMovement({ ...base, type: MovementType.ISSUE, quantity: -11 }),
    ).rejects.toThrow('Stock cannot go below zero');
    expect(mock.movements).toHaveLength(1);
  });

  it('rejects a zero quantity', async () => {
    await expect(
      postMovement({ ...base, type: MovementType.RECEIPT, quantity: 0 }),
    ).rejects.toThrow('non-zero');
  });

  it('requires a reason for an adjustment', async () => {
    await expect(
      postMovement({ ...base, type: MovementType.ADJUSTMENT, quantity: 1 }),
    ).rejects.toThrow('reason is required');
  });

  it('corrects by a reversing entry that must exactly cancel the original', async () => {
    await postMovement({ ...base, type: MovementType.OPENING, quantity: 10 });
    const issue = await postMovement({ ...base, type: MovementType.ISSUE, quantity: -4 });

    await expect(
      postMovement({ ...base, type: MovementType.REVERSAL, quantity: 5, reason: 'wrong', reversesId: issue.id }),
    ).rejects.toThrow('exactly cancel');

    await postMovement({ ...base, type: MovementType.REVERSAL, quantity: 4, reason: 'entered by mistake', reversesId: issue.id });
    expect(mock.movements.reduce((t, m) => t + m.quantity, 0)).toBe(10);
    expect(mock.movements).toHaveLength(3);
  });

  it('leaves out batches that have been fully issued', async () => {
    await postMovement({ ...base, type: MovementType.OPENING, quantity: 10 });
    await postMovement({ ...base, type: MovementType.ISSUE, quantity: -10 });
    const result = await getStockByProduct('c1', 'p1');
    expect(result.stock).toHaveLength(0);
  });

  it('does not show another company its item', async () => {
    await expect(getStockByProduct('c2', 'p1')).rejects.toThrow('Item not found');
  });
});
