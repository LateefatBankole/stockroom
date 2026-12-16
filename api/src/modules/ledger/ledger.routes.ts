import { NextFunction, Request, Response, Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth';
import { getStockByProduct } from './ledger.service';

const querySchema = z.object({ productId: z.string().min(1, 'productId is required') });

export const stockRouter = Router();

// GET /api/v1/stock?productId=  (BRD Annexure A.3)
stockRouter.get('/', authenticate, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { productId } = querySchema.parse(req.query);
    res.json(await getStockByProduct(req.user!.companyId, productId));
  } catch (err) {
    next(err);
  }
});
