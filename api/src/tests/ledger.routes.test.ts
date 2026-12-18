import { describe, it, expect, vi } from 'vitest';
import express from 'express';
import request from 'supertest';

vi.mock('../lib/prisma', () => ({ prisma: {} }));

import { stockRouter } from '../modules/ledger/ledger.routes';
import { errorHandler } from '../middleware/errorHandler';

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/v1/stock', stockRouter);
  app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
  app.use(errorHandler);
  return app;
}

describe('movements cannot be changed through the API', () => {
  for (const method of ['post', 'put', 'patch', 'delete'] as const) {
    it(`${method.toUpperCase()} on a movement returns an error`, async () => {
      const res = await request(makeApp())[method]('/api/v1/stock/some-movement-id').send({ quantity: 999 });
      expect(res.status).toBe(404);
    });
  }
});
