import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MovementType } from '@prisma/client';

const mock = vi.hoisted(() => {
  const movements: any[] = [];
  let lockChain = Promise.resolve();

  const matches = (m: any, where: any) =>
    (!where.companyId || m.companyId === where.companyId) &&
    (!where.siteId || m.siteId === where.siteId) &&
    (!where.batchId || m.batchId === where.batchId);

  const tx = {
    site: {
      findFirst: vi.fn(async (a: any) =>
        a.where.companyId === 'c1' && a.where.id === 's1' ? { id: 's1' } : null,
      ),
    },
    batch: {
      findFirst: vi.fn(async (a: any) =>
        a.where.companyId === 'c1' && a.where.id === 'b1'
          ? { id: 'b1', productVariantId: 'v1', blockedAt: null }
          : null,
      ),
    },
    stockMovement: {
      findFirst: vi.fn(async (a: any) =>
        movements.find((m) => m.id === a.where.id && m.companyId === a.where.companyId) ?? null,
      ),
      aggregate: vi.fn(async (a: any) => {
        // Yield briefly to simulate async DB roundtrip under concurrency
        await Promise.resolve();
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
    // Serialize transactions per advisory lock just like PostgreSQL pg_advisory_xact_lock
    $transaction: vi.fn((fn: any) => {
      const next = lockChain.then(() => fn(tx));
      lockChain = next.catch(() => {});
      return next;
    }),
    product: {
      findFirst: vi.fn(async (a: any) =>
        a.where.companyId === 'c1' && a.where.id === 'p1' ? { id: 'p1' } : null,
      ),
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

  const emitStockUpdated = vi.fn();

  return { prisma, movements, emitStockUpdated };
});

vi.mock('../lib/prisma', () => ({ prisma: mock.prisma }));
vi.mock('../lib/socket', () => ({ emitStockUpdated: mock.emitStockUpdated }));

import { postMovement, getStockByProduct } from '../modules/ledger/ledger.service';

describe('50-parallel-entry concurrency & live stock emission', () => {
  beforeEach(() => {
    mock.movements.length = 0;
    mock.emitStockUpdated.mockClear();
  });

  it('keeps stock on hand equal to the exact sum of all movements across 50 parallel entries', async () => {
    // Seed initial stock so parallel sales can succeed alongside parallel receipts
    await postMovement({
      companyId: 'c1',
      siteId: 's1',
      batchId: 'b1',
      type: MovementType.RECEIPT,
      quantity: 200,
      actorId: 'u1',
    });

    // Fire 50 concurrent movements on the same item/batch (30 receipts + 20 sales)
    const entries = Array.from({ length: 50 }, (_, idx) =>
      postMovement({
        companyId: 'c1',
        siteId: 's1',
        batchId: 'b1',
        type: idx % 5 < 3 ? MovementType.RECEIPT : MovementType.ISSUE,
        quantity: idx % 5 < 3 ? 10 : -4,
        actorId: 'u1',
      }),
    );

    const results = await Promise.all(entries);
    expect(results).toHaveLength(50);

    const expectedSum = mock.movements.reduce((acc, m) => acc + m.quantity, 0);
    // 200 initial + 30 * 10 - 20 * 4 = 420
    expect(expectedSum).toBe(420);

    const stock = await getStockByProduct('c1', 'p1');
    expect(stock.stock).toHaveLength(1);
    expect(stock.stock[0].onHand).toBe(expectedSum);

    // 1 initial + 50 parallel = 51 live stock:updated socket emissions
    expect(mock.emitStockUpdated).toHaveBeenCalledTimes(51);
  });
});
