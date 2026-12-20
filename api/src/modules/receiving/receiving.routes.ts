import { Request, Router } from 'express';
import { UserRole } from '@prisma/client';
import { authenticate } from '../../middleware/auth';
import { requireRole } from '../../middleware/rbac';
import {
  createPurchaseOrderSchema,
  createReceiptSchema,
  createSupplierSchema,
} from './receiving.schemas';
import {
  createPurchaseOrder,
  createSupplier,
  getPurchaseOrder,
  listPurchaseOrders,
  listSuppliers,
  receiveAgainstPurchaseOrder,
} from './receiving.service';

function actorOf(req: Request) {
  const u = req.user!;
  return { id: u.id, companyId: u.companyId, role: u.role, siteIds: u.siteIds };
}

export const suppliersRouter = Router();

suppliersRouter.post(
  '/',
  authenticate,
  requireRole(UserRole.ADMINISTRATOR, UserRole.WAREHOUSE_MANAGER),
  async (req, res, next) => {
    try {
      const input = createSupplierSchema.parse(req.body);
      res.status(201).json(await createSupplier(req.user!.companyId, input));
    } catch (err) {
      next(err);
    }
  },
);

suppliersRouter.get('/', authenticate, async (req, res, next) => {
  try {
    res.json(await listSuppliers(req.user!.companyId));
  } catch (err) {
    next(err);
  }
});

export const purchaseOrdersRouter = Router();

purchaseOrdersRouter.post(
  '/',
  authenticate,
  requireRole(UserRole.ADMINISTRATOR, UserRole.WAREHOUSE_MANAGER),
  async (req, res, next) => {
    try {
      const input = createPurchaseOrderSchema.parse(req.body);
      res.status(201).json(await createPurchaseOrder(actorOf(req), input));
    } catch (err) {
      next(err);
    }
  },
);

purchaseOrdersRouter.get('/', authenticate, async (req, res, next) => {
  try {
    res.json(await listPurchaseOrders(req.user!.companyId));
  } catch (err) {
    next(err);
  }
});

purchaseOrdersRouter.get('/:id', authenticate, async (req, res, next) => {
  try {
    res.json(await getPurchaseOrder(req.user!.companyId, req.params.id));
  } catch (err) {
    next(err);
  }
});

export const receiptsRouter = Router();

// POST /api/v1/receipts: receive against a PO line (BRD Annexure A.3)
receiptsRouter.post(
  '/',
  authenticate,
  requireRole(UserRole.ADMINISTRATOR, UserRole.WAREHOUSE_MANAGER),
  async (req, res, next) => {
    try {
      const input = createReceiptSchema.parse(req.body);
      res.status(201).json(await receiveAgainstPurchaseOrder(actorOf(req), input));
    } catch (err) {
      next(err);
    }
  },
);
