import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { authenticate } from '../../middleware/auth';
import { requireRole } from '../../middleware/rbac';
import * as ctrl from './products.controller';

export const productsRouter = Router();

productsRouter.use(authenticate);

// Search and read items (all authenticated company users, including counter staff & viewer)
productsRouter.get('/', ctrl.handleSearchProducts);
productsRouter.get('/:id', ctrl.handleGetProduct);

// Create and update items
productsRouter.post(
  '/',
  requireRole(UserRole.ADMINISTRATOR, UserRole.WAREHOUSE_MANAGER, UserRole.PHARMACIST),
  ctrl.handleCreateProduct,
);
productsRouter.patch(
  '/:id',
  requireRole(UserRole.ADMINISTRATOR, UserRole.WAREHOUSE_MANAGER, UserRole.PHARMACIST),
  ctrl.handleUpdateProduct,
);

// Schedule H classification restricted to Pharmacist (BRD Section 6)
productsRouter.patch(
  '/:id/schedule',
  requireRole(UserRole.PHARMACIST),
  ctrl.handleUpdateSchedule,
);

// Soft discontinue / deactivate item (Rule 10, R8)
productsRouter.patch(
  '/:id/status',
  requireRole(UserRole.ADMINISTRATOR, UserRole.WAREHOUSE_MANAGER, UserRole.PHARMACIST),
  ctrl.handleUpdateProductStatus,
);

// Pack variants (R6)
productsRouter.post(
  '/:id/variants',
  requireRole(UserRole.ADMINISTRATOR, UserRole.WAREHOUSE_MANAGER, UserRole.PHARMACIST),
  ctrl.handleAddVariant,
);
productsRouter.patch(
  '/:id/variants/:variantId',
  requireRole(UserRole.ADMINISTRATOR, UserRole.WAREHOUSE_MANAGER, UserRole.PHARMACIST),
  ctrl.handleUpdateVariant,
);
productsRouter.patch(
  '/:id/variants/:variantId/status',
  requireRole(UserRole.ADMINISTRATOR, UserRole.WAREHOUSE_MANAGER, UserRole.PHARMACIST),
  ctrl.handleToggleVariantStatus,
);
