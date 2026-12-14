import { NextFunction, Request, Response } from 'express';
import { UserRole } from '@prisma/client';
import { ForbiddenError, UnauthorizedError } from '../lib/errors';

/**
 * Enforces role-based access control on the server (BRD Section 10).
 */
export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError());
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(new ForbiddenError(`Role ${req.user.role} is not permitted to perform this action`));
      return;
    }
    next();
  };
}

/**
 * Enforces BRD R2: a user can view stock across all company sites,
 * but operational actions at a site are restricted to sites they are assigned to
 * (Administrators may act across all sites within their company).
 */
export function requireSiteAccess(getSiteId: (req: Request) => string | undefined) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError());
      return;
    }
    if (req.user.role === UserRole.ADMINISTRATOR) {
      next();
      return;
    }
    const siteId = getSiteId(req);
    if (!siteId || !req.user.siteIds.includes(siteId)) {
      next(new ForbiddenError('You can only perform actions at your assigned site(s)'));
      return;
    }
    next();
  };
}
