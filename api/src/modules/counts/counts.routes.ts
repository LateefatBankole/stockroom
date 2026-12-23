import { Request, Router } from 'express';
import { UserRole } from '@prisma/client';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth';
import { requireRole } from '../../middleware/rbac';
import {
  approveCount,
  createCount,
  getCountForApprover,
  listPendingCounts,
  rejectCount,
} from './counts.service';

const createSchema = z.object({
  siteId: z.string().min(1),
  notes: z.string().trim().max(500).optional(),
  lines: z
    .array(z.object({ batchId: z.string().min(1), countedQty: z.number().int().min(0) }))
    .min(1)
    .max(500),
});

const approveSchema = z.object({
  reason: z.enum(['DAMAGED', 'EXPIRED', 'MISCOUNT', 'FOUND', 'SAMPLE', 'OTHER']),
  note: z.string().trim().max(500).optional(),
});

const rejectSchema = z.object({ note: z.string().trim().min(1).max(500) });

function actorOf(req: Request) {
  const u = req.user!;
  return { id: u.id, companyId: u.companyId, role: u.role, siteIds: u.siteIds };
}

const counters = [
  UserRole.ADMINISTRATOR,
  UserRole.WAREHOUSE_MANAGER,
  UserRole.STORE_MANAGER,
  UserRole.STORE_STAFF,
];
const approvers = [UserRole.ADMINISTRATOR, UserRole.WAREHOUSE_MANAGER, UserRole.STORE_MANAGER];

export const countsRouter = Router();

// POST /api/v1/counts: record what was found (BRD Annexure A.3). The response has no system figures.
countsRouter.post('/', authenticate, requireRole(...counters), async (req, res, next) => {
  try {
    const input = createSchema.parse(req.body);
    res.status(201).json(await createCount(actorOf(req), input));
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/counts: counts waiting for a decision
countsRouter.get('/', authenticate, requireRole(...approvers), async (req, res, next) => {
  try {
    res.json(await listPendingCounts(actorOf(req)));
  } catch (err) {
    next(err);
  }
});

// GET /api/v1/counts/:id: figures and difference, for approvers only
countsRouter.get('/:id', authenticate, requireRole(...approvers), async (req, res, next) => {
  try {
    res.json(await getCountForApprover(actorOf(req), req.params.id));
  } catch (err) {
    next(err);
  }
});

// POST /api/v1/counts/:id/approve (BRD Annexure A.3)
countsRouter.post('/:id/approve', authenticate, requireRole(...approvers), async (req, res, next) => {
  try {
    const input = approveSchema.parse(req.body);
    res.json(await approveCount(actorOf(req), req.params.id, input));
  } catch (err) {
    next(err);
  }
});

countsRouter.post('/:id/reject', authenticate, requireRole(...approvers), async (req, res, next) => {
  try {
    const input = rejectSchema.parse(req.body);
    res.json(await rejectCount(actorOf(req), req.params.id, input));
  } catch (err) {
    next(err);
  }
});
