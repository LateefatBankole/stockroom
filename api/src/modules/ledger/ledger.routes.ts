import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth';
import { getStockByProduct } from './ledger.service';
import { getInTransit } from '../transfers/transfers.service';

const querySchema = z.object({ productId: z.string().min(1, 'productId is required') });

export const stockRouter = Router();

// GET /api/v1/stock?productId=  (BRD Annexure A.3): stock by site and batch, with in-transit
stockRouter.get('/', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { productId } = querySchema.parse(req.query);
    const stock = await getStockByProduct(req.user!.companyId, productId);
    const inTransit = await getInTransit(req.user!.companyId, productId);
    res.json({ ...stock, inTransit });
  } catch (err) {
    next(err);
  }
});
