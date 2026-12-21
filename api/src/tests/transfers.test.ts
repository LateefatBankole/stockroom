import { describe, it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => {
  const s = {
    sites: [] as any[],
    batches: [] as any[],
    movements: [] as any[],
    transfers: [] as any[],
    lines: [] as any[],
    seq: 0,
  };
  const nextId = (p: string) => `${p}${++s.seq}`;
  const match = (cond: any, v: any) =>
    cond === undefined
      ? true
      : cond !== null && typeof cond === 'object' && 'in' in cond
        ? cond.in.includes(v)
        : cond === v;
  const rows = (w: any) =>
    s.movements.filter(
      (m) => m.companyId === w.companyId && match(w.siteId, m.siteId) && match(w.batchId, m.batchId),
    );
  const withLines = (t: any) => ({ ...t, lines: s.lines.filter((l) => l.transferId === t.id) });

  const db: any = {
    $executeRaw: async () => 1,
    $transaction: async (fn: any) => fn(db),
    site: {
      findMany: async (a: any) =>
        s.sites
          .filter((x) => x.companyId === a.where.companyId && a.where.id.in.includes(x.id))
          .map((x) => ({ id: x.id })),
      findFirst: async (a: any) =>
        s.sites.some((x) => x.id === a.where.id && x.companyId === a.where.companyId)
          ? { id: a.where.id }
          : null,
    },
    productVariant: {
      findFirst: async (a: any) => (a.where.companyId === 'c1' && a.where.id === 'v1' ? { id: 'v1' } : null),
    },
    batch: {
      findMany: async (a: any) =>
        s.batches
          .filter(
            (b) =>
              b.companyId === a.where.companyId &&
              b.productVariantId === a.where.productVariantId &&
              !b.blockedAt &&
              b.expiryDate >= a.where.expiryDate.gte,
          )
          .sort((x, y) => x.expiryDate - y.expiryDate || x.receivedAt - y.receivedAt)
          .map((b) => ({ id: b.id })),
      findFirst: async (a: any) =>
        s.batches.find((b) => b.id === a.where.id && b.companyId === a.where.companyId) ?? null,
    },
    stockMovement: {
      aggregate: async (a: any) => {
        const r = rows(a.where);
        return { _sum: { quantity: r.length ? r.reduce((n: number, m: any) => n + m.quantity, 0) : null } };
      },
      groupBy: async (a: any) => {
        const out = new Map<string, any>();
        for (const m of rows(a.where)) {
          const g = out.get(m.batchId) ?? { batchId: m.batchId, _sum: { quantity: 0 } };
          g._sum.quantity += m.quantity;
          out.set(m.batchId, g);
        }
        return Array.from(out.values());
      },
      create: async (a: any) => {
        const row = { id: nextId('m'), createdAt: new Date(), ...a.data };
        s.movements.push(row);
        return row;
      },
    },
    transfer: {
      create: async (a: any) => {
        const t = { id: nextId('t'), ...a.data };
        s.transfers.push(t);
        return t;
      },
      findFirst: async (a: any) => {
        const t = s.transfers.find((x) => x.id === a.where.id && x.companyId === a.where.companyId);
        return t ? withLines(t) : null;
      },
      findUniqueOrThrow: async (a: any) => {
        const t = s.transfers.find((x) => x.id === a.where.id);
        if (!t) throw new Error('missing');
        return withLines(t);
      },
      updateMany: async (a: any) => {
        const t = s.transfers.find(
          (x) => x.id === a.where.id && x.companyId === a.where.companyId && x.status === a.where.status,
        );
        if (!t) return { count: 0 };
        Object.assign(t, a.data);
        return { count: 1 };
      },
    },
    transferLine: {
      create: async (a: any) => {
        const l = { id: nextId('l'), qtyReceived: null, shortfallReason: null, ...a.data };
        s.lines.push(l);
        return l;
      },
      update: async (a: any) => {
        const l = s.lines.find((x) => x.id === a.where.id);
        Object.assign(l, a.data);
        return l;
      },
      findMany: async (a: any) =>
        s.lines
          .filter(
            (l) =>
              l.companyId === a.where.companyId &&
              l.productVariantId === 'v1' &&
              a.where.productVariant.productId === 'p1' &&
              s.transfers.find((t) => t.id === l.transferId)?.status === a.where.transfer.status,
          )
          .map((l) => ({
            ...l,
            transfer: s.transfers.find((t) => t.id === l.transferId),
            batch: s.batches.find((b) => b.id === l.batchId),
          })),
    },
  };
  return { s, db };
});

vi.mock('../lib/prisma', () => ({ prisma: h.db }));

import { dispatchTransfer, getInTransit, receiveTransfer } from '../modules/transfers/transfers.service';
import { postMovement } from '../modules/ledger/ledger.service';

const months = (n: number) => {
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() + n);
  d.setUTCHours(0, 0, 0, 0);
  return d;
};

const wm: any = { id: 'u1', companyId: 'c1', role: 'WAREHOUSE_MANAGER', siteIds: ['wh'] };
const sm: any = { id: 'u2', companyId: 'c1', role: 'STORE_MANAGER', siteIds: ['s1'] };
const send = (qty: number) => ({
  fromSiteId: 'wh',
  toSiteId: 's1',
  lines: [{ productVariantId: 'v1', quantity: qty }],
});
const short = (t: any, n: number, reason?: string) => ({
  lines: t.lines.map((l: any, i: number) => ({
    lineId: l.id,
    quantityReceived: i === 0 ? l.qtySent - n : l.qtySent,
    reason: i === 0 ? reason : undefined,
  })),
});
const totalIn = () =>
  h.s.movements.filter((m) => m.type === 'TRANSFER_IN').reduce((n: number, m: any) => n + m.quantity, 0);

beforeEach(() => {
  const s = h.s;
  s.seq = 0;
  s.sites = [
    { id: 'wh', companyId: 'c1' },
    { id: 's1', companyId: 'c1' },
  ];
  s.transfers = [];
  s.lines = [];
  s.movements = [];
  const batch = (id: string, expiryDate: Date, extra: any = {}) => ({
    id,
    companyId: 'c1',
    productVariantId: 'v1',
    expiryDate,
    receivedAt: new Date('2026-01-01'),
    blockedAt: null,
    ...extra,
  });
  s.batches = [
    batch('b0', new Date('2020-01-31')), // expired
    batch('bx', months(1), { blockedAt: new Date() }), // recalled
    batch('b2', months(3)),
    batch('b1', months(6)),
  ];
  const stock = (batchId: string, quantity: number) =>
    s.movements.push({ id: `seed-${batchId}`, companyId: 'c1', siteId: 'wh', batchId, type: 'OPENING', quantity });
  stock('b0', 50);
  stock('bx', 50);
  stock('b2', 60);
  stock('b1', 40);
});

describe('transfers: dispatch', () => {
  it('takes the earliest-expiry usable batches first and skips expired and recalled ones', async () => {
    const t = await dispatchTransfer(wm, send(70));
    expect(t.status).toBe('DISPATCHED');
    const out = h.s.movements.filter((m) => m.type === 'TRANSFER_OUT');
    expect(out.map((m: any) => [m.batchId, m.quantity])).toEqual([
      ['b2', -60],
      ['b1', -10],
    ]);
  });

  it('refuses when there is not enough usable stock', async () => {
    await expect(dispatchTransfer(wm, send(500))).rejects.toThrow('Not enough usable stock');
  });

  it('refuses to dispatch from a site the user does not work at', async () => {
    const other: any = { id: 'u3', companyId: 'c1', role: 'WAREHOUSE_MANAGER', siteIds: ['s9'] };
    await expect(dispatchTransfer(other, send(5))).rejects.toThrow(/own site/);
  });
});

describe('transfers: receive', () => {
  it('shows stock in transit while dispatched, and it goes down by the same amount when received', async () => {
    const t = await dispatchTransfer(wm, send(70));
    let transit = await getInTransit('c1', 'p1');
    expect(transit.reduce((n: number, r: any) => n + r.quantity, 0)).toBe(70);

    const done = await receiveTransfer(sm, t.id, {});
    expect(done.status).toBe('RECEIVED');
    transit = await getInTransit('c1', 'p1');
    expect(transit).toHaveLength(0);
    expect(totalIn()).toBe(70);
  });

  it('refuses to receive a transfer that was never dispatched', async () => {
    h.s.transfers.push({ id: 'draft1', companyId: 'c1', fromSiteId: 'wh', toSiteId: 's1', status: 'DRAFT' });
    await expect(receiveTransfer(sm, 'draft1', {})).rejects.toThrow(/not been dispatched/);
    await expect(receiveTransfer(sm, 'nope', {})).rejects.toThrow(/not found/i);
  });

  it('cannot be received twice', async () => {
    const t = await dispatchTransfer(wm, send(70));
    await receiveTransfer(sm, t.id, {});
    await expect(receiveTransfer(sm, t.id, {})).rejects.toThrow(/already been received/);
    expect(totalIn()).toBe(70);
  });

  it('lets only one of two parallel receives succeed', async () => {
    const t = await dispatchTransfer(wm, send(70));
    const results = await Promise.allSettled([receiveTransfer(sm, t.id, {}), receiveTransfer(sm, t.id, {})]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(totalIn()).toBe(70);
  });

  it('needs a reason for a shortfall, and a manager note when it is over 2%', async () => {
    const t = await dispatchTransfer(wm, send(70));
    await expect(receiveTransfer(sm, t.id, short(t, 5))).rejects.toThrow(/reason is required/);
    await expect(receiveTransfer(sm, t.id, short(t, 5, 'damaged'))).rejects.toThrow(/2%/);
    const done = await receiveTransfer(sm, t.id, {
      ...short(t, 5, 'damaged'),
      managerNote: 'Outer box crushed on the van',
    });
    expect(done.status).toBe('RECEIVED');
    expect(totalIn()).toBe(65);
  });

  it('accepts a shortfall of 2% or less with just a reason', async () => {
    const t = await dispatchTransfer(wm, send(70));
    const done = await receiveTransfer(sm, t.id, short(t, 1, 'one strip torn'));
    expect(done.status).toBe('RECEIVED');
    expect(totalIn()).toBe(69);
  });

  it('refuses to receive more than was sent', async () => {
    const t = await dispatchTransfer(wm, send(70));
    const body = { lines: [{ lineId: t.lines[0].id, quantityReceived: t.lines[0].qtySent + 1 }] };
    await expect(receiveTransfer(sm, t.id, body)).rejects.toThrow(/more than/);
  });

  it('refuses a user who does not work at the destination, and another company', async () => {
    const t = await dispatchTransfer(wm, send(70));
    await expect(receiveTransfer(wm, t.id, {})).rejects.toThrow(/own site/);
    const other: any = { id: 'u9', companyId: 'c2', role: 'ADMINISTRATOR', siteIds: [] };
    await expect(receiveTransfer(other, t.id, {})).rejects.toThrow(/not found/i);
  });
});

describe('recalled or blocked batches', () => {
  it('cannot be issued or sent, but can still be received into stock', async () => {
    const base = { companyId: 'c1', actorId: 'u1', siteId: 'wh', batchId: 'bx' };
    await expect(postMovement({ ...base, type: 'ISSUE' as any, quantity: -1 })).rejects.toThrow(/recalled or blocked/);
    await expect(postMovement({ ...base, type: 'TRANSFER_OUT' as any, quantity: -1 })).rejects.toThrow(/recalled or blocked/);
    const row = await postMovement({ ...base, type: 'TRANSFER_IN' as any, quantity: 1 });
    expect(row.quantity).toBe(1);
  });
});

describe('recall while stock is on the van', () => {
  it('flags van stock as recalled, still receives it at the shop, and keeps it blocked there', async () => {
    const t = await dispatchTransfer(wm, send(70));

    // A recall is raised while the stock is on the van
    h.s.batches.find((b: any) => b.id === 'b2').blockedAt = new Date();

    const transit = await getInTransit('c1', 'p1');
    expect(transit.find((r: any) => r.batchId === 'b2')?.recalled).toBe(true);
    expect(transit.find((r: any) => r.batchId === 'b1')?.recalled).toBe(false);

    // The shop still receives it, so the numbers stay true
    const done = await receiveTransfer(sm, t.id, {});
    expect(done.status).toBe('RECEIVED');
    const arrived = h.s.movements.find(
      (m: any) => m.type === 'TRANSFER_IN' && m.batchId === 'b2' && m.siteId === 's1',
    );
    expect(arrived.quantity).toBe(60);

    // But nobody can sell it or send it on
    const base = { companyId: 'c1', actorId: 'u2', siteId: 's1', batchId: 'b2' };
    await expect(postMovement({ ...base, type: 'ISSUE' as any, quantity: -1 })).rejects.toThrow(/recalled or blocked/);
    await expect(postMovement({ ...base, type: 'TRANSFER_OUT' as any, quantity: -1 })).rejects.toThrow(/recalled or blocked/);
  });
});
