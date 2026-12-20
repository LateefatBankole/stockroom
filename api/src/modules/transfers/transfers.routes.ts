import { Request, Router } from 'express';
import { UserRole } from '@prisma/client';
import { z } from 'zod';
import { authenticate } from '../../middleware/auth';
import { requireRole } from '../../middleware/rbac';
import { dispatchTransfer, getTransfer, receiveTransfer } from './transfers.service';

const dispatchSchema = z.object({
  fromSiteId: z.string().min(1),
  toSiteId: z.string().min(1),
  vehicleNo: z.string().trim().max(30).optional(),
  driverName: z.string().trim().max(80).optional(),
  lines: z
    .array(z.object({ productVariantId: z.string().min(1), quantity: z.number().int().positive() }))
    .min(1)
    .max(100),
});

const receiveSchema = z.object({
  lines: z
    .array(
      z.object({
        lineId: z.string().min(1),
        quantityReceived: z.number().int().min(0),
        reason: z.string().trim().max(200).optional(),
      }),
    )
    .optional(),
  managerNote: z.string().trim().max(500).optional(),
});

function actorOf(req: Request) {
  const u = req.user!;
  return { id: u.id, companyId: u.companyId, role: u.role, siteIds: u.siteIds };
}

export const transfersRouter = Router();

// POST /api/v1/transfers: dispatch (BRD Annexure A.3)
transfersRouter.post(
  '/',
  authenticate,
  requireRole(UserRole.ADMINISTRATOR, UserRole.WAREHOUSE_MANAGER),
  async (req, res, next) => {
    try {
      const input = dispatchSchema.parse(req.body);
      res.status(201).json(await dispatchTransfer(actorOf(req), input));
    } catch (err) {
      next(err);
    }
  },
);

// POST /api/v1/transfers/:id/receive: receive (BRD Annexure A.3)
transfersRouter.post(
  '/:id/receive',
  authenticate,
  requireRole(UserRole.ADMINISTRATOR, UserRole.WAREHOUSE_MANAGER, UserRole.STORE_MANAGER),
  async (req, res, next) => {
    try {
      const input = receiveSchema.parse(req.body ?? {});
      res.json(await receiveTransfer(actorOf(req), req.params.id, input));
    } catch (err) {
      next(err);
    }
  },
);

// GET /api/v1/transfers/:id: any signed-in user in the company can look (R2)
transfersRouter.get('/:id', authenticate, async (req, res, next) => {
  try {
    res.json(await getTransfer(req.user!.companyId, req.params.id));
  } catch (err) {
    next(err);
  }
});
