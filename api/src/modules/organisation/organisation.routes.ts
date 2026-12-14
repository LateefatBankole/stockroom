import { Router } from 'express';
import { UserRole } from '@prisma/client';
import { authenticate } from '../../middleware/auth';
import { requireRole } from '../../middleware/rbac';
import * as ctrl from './organisation.controller';

export const organisationRouter = Router();

organisationRouter.use(authenticate);

// Company profile & settings
organisationRouter.get('/company', ctrl.handleGetCompany);
organisationRouter.patch('/company', requireRole(UserRole.ADMINISTRATOR), ctrl.handleUpdateCompany);

// Sites (Warehouse & Retail Stores)
organisationRouter.get('/sites', ctrl.handleListSites);
organisationRouter.get('/sites/:id', ctrl.handleGetSite);
organisationRouter.post('/sites', requireRole(UserRole.ADMINISTRATOR), ctrl.handleCreateSite);
organisationRouter.patch('/sites/:id', requireRole(UserRole.ADMINISTRATOR), ctrl.handleUpdateSite);
organisationRouter.patch(
  '/sites/:id/status',
  requireRole(UserRole.ADMINISTRATOR),
  ctrl.handleToggleSiteStatus,
);

// Locations / Racks / Bins within a site
organisationRouter.get('/sites/:siteId/locations', ctrl.handleListLocations);
organisationRouter.post(
  '/sites/:siteId/locations',
  requireRole(UserRole.ADMINISTRATOR, UserRole.WAREHOUSE_MANAGER, UserRole.STORE_MANAGER),
  ctrl.handleCreateLocation,
);
organisationRouter.patch(
  '/locations/:id',
  requireRole(UserRole.ADMINISTRATOR, UserRole.WAREHOUSE_MANAGER, UserRole.STORE_MANAGER),
  ctrl.handleUpdateLocation,
);
organisationRouter.patch(
  '/locations/:id/status',
  requireRole(UserRole.ADMINISTRATOR, UserRole.WAREHOUSE_MANAGER, UserRole.STORE_MANAGER),
  ctrl.handleToggleLocationStatus,
);

// Users & Role/Site Assignments
organisationRouter.get('/users', ctrl.handleListUsers);
organisationRouter.get('/users/:id', ctrl.handleGetUser);
organisationRouter.post('/users', requireRole(UserRole.ADMINISTRATOR), ctrl.handleCreateUser);
organisationRouter.patch('/users/:id', requireRole(UserRole.ADMINISTRATOR), ctrl.handleUpdateUser);
organisationRouter.patch(
  '/users/:id/status',
  requireRole(UserRole.ADMINISTRATOR),
  ctrl.handleToggleUserStatus,
);
