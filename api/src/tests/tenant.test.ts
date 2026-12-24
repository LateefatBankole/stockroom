import { describe, it, expect, vi } from 'vitest';

const h = vi.hoisted(() => {
  const users: Record<string, any> = {
    'a-admin': { id: 'ua1', companyId: 'cA', role: 'ADMINISTRATOR', email: 'a@a.test', fullName: 'A Admin', siteIds: [] },
    'b-admin': { id: 'ub1', companyId: 'cB', role: 'ADMINISTRATOR', email: 'b@b.test', fullName: 'B Admin', siteIds: [] },
  };
  // Everything in here belongs to company A.
  const data = {
    products: [{ id: 'p1', companyId: 'cA' }] as any[],
    sites: [
      { id: 'sA', companyId: 'cA' },
      { id: 'sA2', companyId: 'cA' },
    ] as any[],
    suppliers: [{ id: 'sup1', companyId: 'cA', code: 'S1', name: 'Supplier One', isActive: true }] as any[],
    purchaseOrders: [
      { id: 'po1', companyId: 'cA', poNumber: 'PO-1', status: 'OPEN', siteId: 'sA', createdAt: new Date() },
    ] as any[],
    transfers: [{ id: 't1', companyId: 'cA', fromSiteId: 'sA', toSiteId: 'sA2', status: 'DISPATCHED' }] as any[],
    counts: [
      { id: 'k1', companyId: 'cA', countNo: 'CNT-1', siteId: 'sA', status: 'PENDING_APPROVAL', createdAt: new Date(), decisionNote: null },
    ] as any[],
    recalls: [
      {
        id: 'r1',
        companyId: 'cA',
        recallNo: 'REC-1',
        productId: 'p1',
        batchNo: 'B1',
        status: 'ACTIVE',
        reason: 'Contamination',
        createdAt: new Date(),
        liftedAt: null,
        liftReason: null,
      },
    ] as any[],
  };
  const same = (rows: any[], where: any) =>
    rows.find((r) => r.id === where.id && r.companyId === where.companyId) ?? null;
  const ofCompany = (rows: any[], where: any) => rows.filter((r) => r.companyId === where.companyId);

  const db: any = {
    $transaction: async (fn: any) => fn(db),
    $executeRaw: async () => 1,
    product: { findFirst: async (a: any) => same(data.products, a.where) },
    site: {
      findFirst: async (a: any) => same(data.sites, a.where),
      findMany: async (a: any) =>
        data.sites
          .filter((s) => s.companyId === a.where.companyId && a.where.id.in.includes(s.id))
          .map((s) => ({ id: s.id })),
    },
    supplier: {
      findFirst: async (a: any) => same(data.suppliers, a.where),
      findMany: async (a: any) => ofCompany(data.suppliers, a.where),
    },
    purchaseOrder: {
      findFirst: async (a: any) => {
        const po = same(data.purchaseOrders, a.where);
        return po ? { ...po, lines: [], receipts: [] } : null;
      },
      findMany: async (a: any) => ofCompany(data.purchaseOrders, a.where).map((po) => ({ ...po, lines: [] })),
    },
    transfer: {
      findFirst: async (a: any) => {
        const t = same(data.transfers, a.where);
        return t ? { ...t, lines: [] } : null;
      },
    },
    count: {
      findFirst: async (a: any) => {
        const c = same(data.counts, a.where);
        return c ? { ...c, lines: [] } : null;
      },
      findMany: async (a: any) =>
        ofCompany(data.counts, a.where)
          .filter((c) => c.status === a.where.status)
          .map((c) => ({ ...c, lines: [] })),
    },
    stockMovement: { groupBy: async () => [] },
    batch: { findMany: async () => [] },
    transferLine: { findMany: async () => [] },
    recall: {
      findFirst: async (a: any) => {
        const r = same(data.recalls, a.where);
        return r ? { ...r, product: { id: 'p1', name: 'Product One', baseUnit: 'tab' } } : null;
      },
      findMany: async (a: any) => ofCompany(data.recalls, a.where),
    },
  };
  return { users, data, db };
});

vi.mock('../lib/prisma', () => ({ prisma: h.db }));
vi.mock('../middleware/auth', () => ({
  authenticate: (req: any, res: any, next: any) => {
    const user = h.users[String(req.headers['x-test-user'])];
    if (!user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    req.user = user;
    next();
  },
}));

import express from 'express';
import request from 'supertest';
import { stockRouter } from '../modules/ledger/ledger.routes';
import { transfersRouter } from '../modules/transfers/transfers.routes';
import { countsRouter } from '../modules/counts/counts.routes';
import {
  purchaseOrdersRouter,
  receiptsRouter,
  suppliersRouter,
} from '../modules/receiving/receiving.routes';
import { recallsRouter } from '../modules/recall/recall.routes';
import { errorHandler } from '../middleware/errorHandler';

const app = express();
app.use(express.json());
app.use('/api/v1/stock', stockRouter);
app.use('/api/v1/transfers', transfersRouter);
app.use('/api/v1/counts', countsRouter);
app.use('/api/v1/suppliers', suppliersRouter);
app.use('/api/v1/purchase-orders', purchaseOrdersRouter);
app.use('/api/v1/receipts', receiptsRouter);
app.use('/api/v1/recalls', recallsRouter);
app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
app.use(errorHandler);

const as = (who: string) => ({ 'x-test-user': who });
const notFound = (res: any) => {
  expect(res.status).toBe(404);
  expect(res.body.code).toBe('NOT_FOUND');
};

describe('tenant isolation: a user of one company cannot reach another company\'s records', () => {
  it('company A can reach its own records (so the 404s below are real)', async () => {
    const stock = await request(app).get('/api/v1/stock?productId=p1').set(as('a-admin'));
    expect(stock.status).toBe(200);
    expect(stock.body.productId).toBe('p1');

    expect((await request(app).get('/api/v1/transfers/t1').set(as('a-admin'))).body.id).toBe('t1');
    expect((await request(app).get('/api/v1/counts/k1').set(as('a-admin'))).body.id).toBe('k1');
    expect((await request(app).get('/api/v1/purchase-orders/po1').set(as('a-admin'))).body.id).toBe('po1');
    expect((await request(app).get('/api/v1/purchase-orders').set(as('a-admin'))).body).toHaveLength(1);
    expect((await request(app).get('/api/v1/suppliers').set(as('a-admin'))).body).toHaveLength(1);
    expect((await request(app).get('/api/v1/counts').set(as('a-admin'))).body).toHaveLength(1);
    expect((await request(app).get('/api/v1/recalls').set(as('a-admin'))).body).toHaveLength(1);
    expect((await request(app).get('/api/v1/recalls/r1/pull-list').set(as('a-admin'))).status).toBe(200);
  });

  describe('stock', () => {
    it('company B cannot read company A\'s stock', async () => {
      notFound(await request(app).get('/api/v1/stock?productId=p1').set(as('b-admin')));
    });
  });

  describe('transfers', () => {
    it('company B cannot read company A\'s transfer', async () => {
      notFound(await request(app).get('/api/v1/transfers/t1').set(as('b-admin')));
    });

    it('company B cannot receive company A\'s transfer', async () => {
      notFound(await request(app).post('/api/v1/transfers/t1/receive').send({}).set(as('b-admin')));
      expect(h.data.transfers[0].status).toBe('DISPATCHED');
    });

    it('company B cannot dispatch stock from company A\'s sites', async () => {
      notFound(
        await request(app)
          .post('/api/v1/transfers')
          .send({ fromSiteId: 'sA', toSiteId: 'sA2', lines: [{ productVariantId: 'v1', quantity: 1 }] })
          .set(as('b-admin')),
      );
    });
  });

  describe('counts', () => {
    it('company B cannot read company A\'s count', async () => {
      notFound(await request(app).get('/api/v1/counts/k1').set(as('b-admin')));
    });

    it('company B cannot start a count at company A\'s site', async () => {
      notFound(
        await request(app)
          .post('/api/v1/counts')
          .send({ siteId: 'sA', lines: [{ batchId: 'b1', countedQty: 1 }] })
          .set(as('b-admin')),
      );
    });

    it('company B cannot approve company A\'s count', async () => {
      notFound(
        await request(app).post('/api/v1/counts/k1/approve').send({ reason: 'MISCOUNT' }).set(as('b-admin')),
      );
      expect(h.data.counts[0].status).toBe('PENDING_APPROVAL');
    });

    it('company B does not see company A\'s pending counts', async () => {
      const res = await request(app).get('/api/v1/counts').set(as('b-admin'));
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(0);
    });
  });

  describe('receiving', () => {
    it('company B cannot read company A\'s purchase order', async () => {
      notFound(await request(app).get('/api/v1/purchase-orders/po1').set(as('b-admin')));
    });

    it('company B does not see company A\'s purchase orders or suppliers', async () => {
      const orders = await request(app).get('/api/v1/purchase-orders').set(as('b-admin'));
      expect(orders.body).toHaveLength(0);
      const suppliers = await request(app).get('/api/v1/suppliers').set(as('b-admin'));
      expect(suppliers.body).toHaveLength(0);
    });

    it('company B cannot raise an order with company A\'s supplier and site', async () => {
      const res = await request(app)
        .post('/api/v1/purchase-orders')
        .send({ supplierId: 'sup1', siteId: 'sA', lines: [{ productVariantId: 'v1', orderedQty: 1 }] })
        .set(as('b-admin'));
      notFound(res);
    });

    it('company B cannot receive stock against company A\'s purchase order', async () => {
      const res = await request(app)
        .post('/api/v1/receipts')
        .send({
          purchaseOrderId: 'po1',
          lines: [{ purchaseOrderLineId: 'pol1', quantityReceived: 1, batchNo: 'X1', expiryDate: '2099-12' }],
        })
        .set(as('b-admin'));
      notFound(res);
      expect(res.body.error).toMatch(/purchase order/i);
    });
  });

  describe('recalls', () => {
    it('company B does not see company A\'s recalls', async () => {
      const res = await request(app).get('/api/v1/recalls').set(as('b-admin'));
      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(0);
    });

    it('company B cannot read company A\'s recall pull list', async () => {
      notFound(await request(app).get('/api/v1/recalls/r1/pull-list').set(as('b-admin')));
    });

    it('company B cannot enter a recall for company A\'s product', async () => {
      notFound(
        await request(app)
          .post('/api/v1/recalls')
          .send({ productId: 'p1', batchNo: 'B1', reason: 'Contamination' })
          .set(as('b-admin')),
      );
    });

    it('company B cannot lift company A\'s recall', async () => {
      notFound(
        await request(app)
          .post('/api/v1/recalls/r1/lift')
          .send({ reason: 'False alarm' })
          .set(as('b-admin')),
      );
      expect(h.data.recalls[0].status).toBe('ACTIVE');
    });
  });

  it('nobody can reach these routes without logging in', async () => {
    expect((await request(app).get('/api/v1/stock?productId=p1')).status).toBe(401);
    expect((await request(app).get('/api/v1/purchase-orders')).status).toBe(401);
  });
});
