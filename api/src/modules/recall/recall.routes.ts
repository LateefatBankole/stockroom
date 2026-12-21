import { Request, Router } from 'express';
import { UserRole } from '@prisma/client';
import { authenticate } from '../../middleware/auth';
import { requireRole } from '../../middleware/rbac';
import {
  createRecallSchema,
  disposeRecallSchema,
  liftRecallSchema,
  listRecallsQuerySchema,
} from './recall.schemas';
import {
  createRecall,
  disposeRecalledStock,
  getRecall,
  getRecallPullList,
  liftRecall,
  listRecalls,
} from './recall.service';

function actorOf(req: Request) {
  const u = req.user!;
  return { id: u.id, companyId: u.companyId, role: u.role, siteIds: u.siteIds };
}

export const recallsRouter = Router();

// POST /api/v1/recalls: enter a batch recall (Administrator or Satpur warehouse Pharmacist)
recallsRouter.post(
  '/',
  authenticate,
  requireRole(UserRole.ADMINISTRATOR, UserRole.PHARMACIST),
  async (req, res, next) => {
    try {
      const input = createRecallSchema.parse(req.body);
      res.status(201).json(await createRecall(actorOf(req), input));
    } catch (err) {
      next(err);
    }
  },
);

// POST /api/v1/recalls/:id/lift: lift a recall while preserving history
recallsRouter.post(
  '/:id/lift',
  authenticate,
  requireRole(UserRole.ADMINISTRATOR, UserRole.PHARMACIST),
  async (req, res, next) => {
    try {
      const input = liftRecallSchema.parse(req.body);
      res.json(await liftRecall(actorOf(req), req.params.id, input));
    } catch (err) {
      next(err);
    }
  },
);

// GET /api/v1/recalls: list recalls for company
recallsRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const filters = listRecallsQuerySchema.parse(req.query);
    res.json(await listRecalls(req.user!.companyId, filters));
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/recalls/:id: get recall details + dispositions
recallsRouter.get('/:id', authenticate, async (req, res, next) => {
  try {
    res.json(await getRecall(req.user!.companyId, req.params.id));
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/recalls/:id/pull-list: one-page-per-shop pull list + van in-transit section
recallsRouter.get('/:id/pull-list', authenticate, async (req, res, next) => {
  try {
    res.json(await getRecallPullList(req.user!.companyId, req.params.id));
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/recalls/:id/dispose: return to supplier or write off recalled stock
recallsRouter.post(
  '/:id/dispose',
  authenticate,
  requireRole(
    UserRole.ADMINISTRATOR,
    UserRole.WAREHOUSE_MANAGER,
    UserRole.PHARMACIST,
    UserRole.STORE_MANAGER,
  ),
  async (req, res, next) => {
    try {
      const input = disposeRecallSchema.parse(req.body);
      res.status(201).json(await disposeRecalledStock(actorOf(req), req.params.id, input));
    } catch (err) {
      next(err);
    }
  },
);
