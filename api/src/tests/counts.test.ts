import { describe, it, expect, vi, beforeEach } from 'vitest';

const h = vi.hoisted(() => {
  const s = {
    sites: [] as any[],
    batches: [] as any[],
    movements: [] as any[],
    counts: [] as any[],
    lines: [] as any[],
    seq: 0,
  };
  const nextId = (p: string) => `${p}${++s.seq}`;
  const withLines = (c: any) => ({ ...c, lines: s.lines.filter((l) => l.countId === c.id) });

  const db: any = {
    $transaction: async (fn: any) => fn(db),
    site: {
      findFirst: async (a: any) =>
        s.sites.some((x) => x.id === a.where.id && x.companyId === a.where.companyId)
          ? { id: a.where.id }
          : null,
    },
    batch: {
      findMany: async (a: any) =>
        s.batches.filter((b) => b.companyId === a.where.companyId && a.where.id.in.includes(b.id)),
    },
    stockMovement: {
      groupBy: async (a: any) => {
        const out: any[] = [];
        for (const id of a.where.batchId.in) {
          const rows = s.movements.filter(
            (m) => m.companyId === a.where.companyId && m.siteId === a.where.siteId && m.batchId === id,
          );
          if (rows.length) out.push({ batchId: id, _sum: { quantity: rows.reduce((n, m) => n + m.quantity, 0) } });
        }
        return out;
      },
    },
    count: {
      create: async (a: any) => {
        const c = { id: nextId('c'), createdAt: new Date(), ...a.data };
        s.counts.push(c);
        return c;
      },
      findFirst: async (a: any) => {
        const c = s.counts.find((x) => x.id === a.where.id && x.companyId === a.where.companyId);
        return c ? withLines(c) : null;
      },
      updateMany: async (a: any) => {
        const c = s.counts.find(
          (x) => x.id === a.where.id && x.companyId === a.where.companyId && x.status === a.where.status,
        );
        if (!c) return { count: 0 };
        Object.assign(c, a.data);
        return { count: 1 };
      },
    },
    countLine: {
      create: async (a: any) => {
        const l = { id: nextId('l'), reason: null, note: null, ...a.data };
        s.lines.push(l);
        return l;
      },
      update: async (a: any) => {
        const l = s.lines.find((x) => x.id === a.where.id);
        Object.assign(l, a.data);
        return l;
      },
    },
  };

  const post = vi.fn(async (input: any) => {
    s.movements.push({ id: nextId('m'), ...input });
    return input;
  });
  return { s, db, post };
});

vi.mock('../lib/prisma', () => ({ prisma: h.db }));
vi.mock('../modules/ledger/ledger.service', () => ({ postMovement: h.post }));

import {
  approveCount,
  createCount,
  getCountForApprover,
  rejectCount,
} from '../modules/counts/counts.service';

const staff: any = { id: 'u1', companyId: 'c1', role: 'STORE_STAFF', siteIds: ['s1'] };
const sm: any = { id: 'u2', companyId: 'c1', role: 'STORE_MANAGER', siteIds: ['s1'] };
const smOther: any = { id: 'u5', companyId: 'c1', role: 'STORE_MANAGER', siteIds: ['s9'] };
const whm: any = { id: 'u3', companyId: 'c1', role: 'WAREHOUSE_MANAGER', siteIds: ['wh'] };
const admin: any = { id: 'u4', companyId: 'c1', role: 'ADMINISTRATOR', siteIds: [] };
const otherCompany: any = { id: 'u6', companyId: 'c2', role: 'ADMINISTRATOR', siteIds: [] };

const submit = (lines: { batchId: string; countedQty: number }[], actor: any = staff) =>
  createCount(actor, { siteId: 's1', lines });

beforeEach(() => {
  const s = h.s;
  s.seq = 0;
  s.sites = [{ id: 's1', companyId: 'c1' }];
  s.counts = [];
  s.lines = [];
  s.movements = [];
  h.post.mockClear();
  const batch = (id: string, costPerPack: number) => ({
    id,
    companyId: 'c1',
    productVariantId: 'v1',
    batchNo: id.toUpperCase(),
    expiryDate: new Date('2027-12-31'),
    costPerPack,
    productVariant: { unitsPerPack: 10 },
  });
  s.batches = [batch('b1', 100), batch('b2', 3000), batch('b3', 100)]; // Rs 10, 300 and 10 per unit
  const stock = (batchId: string, quantity: number) =>
    s.movements.push({ id: `seed-${batchId}`, companyId: 'c1', siteId: 's1', batchId, type: 'OPENING', quantity });
  stock('b1', 100);
  stock('b2', 100);
  stock('b3', 200);
});

describe('counts: submitting', () => {
  it('a count with a difference is pending and makes no stock movement', async () => {
    const r = await submit([{ batchId: 'b1', countedQty: 95 }]);
    expect(r.status).toBe('PENDING_APPROVAL');
    expect(h.post).not.toHaveBeenCalled();
    expect(h.s.lines[0]).toMatchObject({ countedQty: 95, expectedQty: 100, difference: -5 });
  });

  it('does not show the counter the system figure', async () => {
    const r = await submit([{ batchId: 'b1', countedQty: 95 }]);
    expect(Object.keys(r).sort()).toEqual(['countNo', 'id', 'lineCount', 'status']);
  });

  it('a count with no difference is completed, needs no approval and posts nothing', async () => {
    const r = await submit([{ batchId: 'b1', countedQty: 100 }]);
    expect(r.status).toBe('COMPLETED');
    await expect(approveCount(sm, r.id, { reason: 'MISCOUNT' })).rejects.toThrow(/no difference/);
    expect(h.post).not.toHaveBeenCalled();
  });

  it('refuses the same batch twice in one count', async () => {
    await expect(
      submit([
        { batchId: 'b1', countedQty: 1 },
        { batchId: 'b1', countedQty: 2 },
      ]),
    ).rejects.toThrow(/counted once/);
  });

  it('refuses a user who does not work at the site', async () => {
    const away: any = { id: 'u7', companyId: 'c1', role: 'STORE_STAFF', siteIds: ['s9'] };
    await expect(submit([{ batchId: 'b1', countedQty: 1 }], away)).rejects.toThrow(/own site/);
  });

  it('does not find another company\'s site', async () => {
    const foreign: any = { id: 'u8', companyId: 'c2', role: 'STORE_STAFF', siteIds: ['s1'] };
    await expect(submit([{ batchId: 'b1', countedQty: 1 }], foreign)).rejects.toThrow(/not found/i);
  });
});

describe('counts: approving', () => {
  it('creates an adjustment movement for the difference', async () => {
    const r = await submit([{ batchId: 'b1', countedQty: 99 }]);
    const done = await approveCount(sm, r.id, { reason: 'MISCOUNT', note: 'recounted twice' });
    expect(done.status).toBe('APPROVED');
    expect(h.post).toHaveBeenCalledTimes(1);
    expect(h.post.mock.calls[0][0]).toMatchObject({
      type: 'ADJUSTMENT',
      quantity: -1,
      siteId: 's1',
      batchId: 'b1',
      referenceType: 'COUNT',
      referenceId: r.id,
    });
  });

  it('keeps sales made while counting: the adjustment is the difference, not a new total', async () => {
    const r = await submit([{ batchId: 'b1', countedQty: 95 }]); // system said 100, so -5
    h.s.movements.push({ id: 'sale', companyId: 'c1', siteId: 's1', batchId: 'b1', type: 'ISSUE', quantity: -10 });
    await approveCount(whm, r.id, { reason: 'DAMAGED' });
    expect(h.post.mock.calls[0][0].quantity).toBe(-5);
  });

  it('a store manager cannot approve a large difference (BRD acceptance 9)', async () => {
    const r = await submit([{ batchId: 'b1', countedQty: 90 }]); // -10 is above the 1 unit / 0.5% limit
    await expect(approveCount(sm, r.id, { reason: 'MISCOUNT' })).rejects.toThrow(/warehouse manager/);
    expect(h.post).not.toHaveBeenCalled();
    const done = await approveCount(whm, r.id, { reason: 'MISCOUNT' });
    expect(done.status).toBe('APPROVED');
  });

  it('more than 50 units needs an administrator', async () => {
    const r = await submit([{ batchId: 'b3', countedQty: 100 }]); // -100 units
    await expect(approveCount(whm, r.id, { reason: 'EXPIRED' })).rejects.toThrow(/only an administrator/);
    expect(h.post).not.toHaveBeenCalled();
    await approveCount(admin, r.id, { reason: 'EXPIRED' });
    expect(h.post).toHaveBeenCalledTimes(1);
  });

  it('more than Rs 5,000 at cost needs an administrator, even under 50 units', async () => {
    const r = await submit([{ batchId: 'b2', countedQty: 80 }]); // -20 units x Rs 300 = Rs 6,000
    await expect(approveCount(whm, r.id, { reason: 'DAMAGED' })).rejects.toThrow(/only an administrator/);
    await approveCount(admin, r.id, { reason: 'DAMAGED' });
    expect(h.post).toHaveBeenCalledTimes(1);
  });

  it('falls back to the variant default cost when a batch has no cost (rule 7)', async () => {
    h.s.batches.push({
      id: 'b4',
      companyId: 'c1',
      productVariantId: 'v1',
      batchNo: 'B4',
      expiryDate: new Date('2027-12-31'),
      costPerPack: null,
      productVariant: { unitsPerPack: 10, defaultCostPerPack: 3000 },
    });
    h.s.movements.push({ id: 'seed-b4', companyId: 'c1', siteId: 's1', batchId: 'b4', type: 'OPENING', quantity: 100 });
    const r = await submit([{ batchId: 'b4', countedQty: 80 }]); // -20 units x Rs 300 = Rs 6,000
    await expect(approveCount(whm, r.id, { reason: 'DAMAGED' })).rejects.toThrow(/only an administrator/);
  });

  it('a store manager can only approve at their own site', async () => {
    const r = await submit([{ batchId: 'b1', countedQty: 99 }]);
    await expect(approveCount(smOther, r.id, { reason: 'MISCOUNT' })).rejects.toThrow(/own site/);
  });

  it('needs a note when the reason is Other', async () => {
    const r = await submit([{ batchId: 'b1', countedQty: 99 }]);
    await expect(approveCount(sm, r.id, { reason: 'OTHER' })).rejects.toThrow(/note is required/);
    expect(h.post).not.toHaveBeenCalled();
  });

  it('cannot be approved twice, even in parallel', async () => {
    const r = await submit([{ batchId: 'b1', countedQty: 99 }]);
    const results = await Promise.allSettled([
      approveCount(sm, r.id, { reason: 'MISCOUNT' }),
      approveCount(sm, r.id, { reason: 'MISCOUNT' }),
    ]);
    expect(results.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(h.post).toHaveBeenCalledTimes(1);
    await expect(approveCount(sm, r.id, { reason: 'MISCOUNT' })).rejects.toThrow(/already/);
  });

  it('does not find another company\'s count', async () => {
    const r = await submit([{ batchId: 'b1', countedQty: 99 }]);
    await expect(approveCount(otherCompany, r.id, { reason: 'MISCOUNT' })).rejects.toThrow(/not found/i);
  });
});

describe('counts: rejecting and viewing', () => {
  it('rejecting makes no stock movement and the count cannot then be approved', async () => {
    const r = await submit([{ batchId: 'b1', countedQty: 99 }]);
    const done = await rejectCount(sm, r.id, { note: 'Recount tomorrow' });
    expect(done.status).toBe('REJECTED');
    expect(h.post).not.toHaveBeenCalled();
    await expect(approveCount(sm, r.id, { reason: 'MISCOUNT' })).rejects.toThrow(/already/);
  });

  it('an approver sees the system figure, the difference and who must approve', async () => {
    const r = await submit([{ batchId: 'b1', countedQty: 90 }]);
    const detail = await getCountForApprover(whm, r.id);
    expect(detail.requiredApprover).toBe('WAREHOUSE_MANAGER');
    expect(detail.lines[0]).toMatchObject({ countedQty: 90, expectedQty: 100, difference: -10 });
  });

  it('counter staff cannot read the figures', async () => {
    const r = await submit([{ batchId: 'b1', countedQty: 90 }]);
    await expect(getCountForApprover(staff, r.id)).rejects.toThrow(/cannot view/);
  });
});
