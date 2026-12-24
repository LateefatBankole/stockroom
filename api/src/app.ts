import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import { authRouter } from './modules/auth/auth.routes';
import { healthRouter } from './modules/health/health.routes';
import { stockRouter } from './modules/ledger/ledger.routes';
import { transfersRouter } from './modules/transfers/transfers.routes';
import { countsRouter } from './modules/counts/counts.routes';
import { organisationRouter } from './modules/organisation/organisation.routes';
import { productsRouter } from './modules/products/products.routes';
import {
  purchaseOrdersRouter,
  receiptsRouter,
  suppliersRouter,
} from './modules/receiving/receiving.routes';
import { recallsRouter } from './modules/recall/recall.routes';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.corsOrigin.split(',').map((o) => o.trim()),
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  app.use('/api/v1/health', healthRouter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/organisation', organisationRouter);
  app.use('/api/v1/products', productsRouter);
  app.use('/api/v1/stock', stockRouter);
  app.use('/api/v1/suppliers', suppliersRouter);
  app.use('/api/v1/purchase-orders', purchaseOrdersRouter);
  app.use('/api/v1/receipts', receiptsRouter);
  app.use('/api/v1/transfers', transfersRouter);
  app.use('/api/v1/counts', countsRouter);
  app.use('/api/v1/recalls', recallsRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Not found', code: 'NOT_FOUND' });
  });

  app.use(errorHandler);

  return app;
}

