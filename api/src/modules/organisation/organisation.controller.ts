import { NextFunction, Request, Response } from 'express';
import {
  createLocationSchema,
  createSiteSchema,
  createUserSchema,
  statusToggleSchema,
  updateCompanySchema,
  updateLocationSchema,
  updateSiteSchema,
  updateUserSchema,
} from './organisation.schemas';
import * as orgService from './organisation.service';

export async function handleGetCompany(req: Request, res: Response, next: NextFunction) {
  try {
    const company = await orgService.getCompanyDetails(req.user!.companyId);
    res.json({ company });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateCompany(req: Request, res: Response, next: NextFunction) {
  try {
    const input = updateCompanySchema.parse(req.body);
    const company = await orgService.updateCompanyDetails(req.user!.companyId, input);
    res.json({ company });
  } catch (err) {
    next(err);
  }
}

export async function handleListSites(req: Request, res: Response, next: NextFunction) {
  try {
    const includeInactive = req.query.includeInactive === 'true';
    const sites = await orgService.listSites(req.user!.companyId, includeInactive);
    res.json({ sites });
  } catch (err) {
    next(err);
  }
}

export async function handleGetSite(req: Request, res: Response, next: NextFunction) {
  try {
    const site = await orgService.getSiteById(req.user!.companyId, String(req.params.id));
    res.json({ site });
  } catch (err) {
    next(err);
  }
}

export async function handleCreateSite(req: Request, res: Response, next: NextFunction) {
  try {
    const input = createSiteSchema.parse(req.body);
    const site = await orgService.createSite(req.user!.companyId, input);
    res.status(201).json({ site });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateSite(req: Request, res: Response, next: NextFunction) {
  try {
    const input = updateSiteSchema.parse(req.body);
    const site = await orgService.updateSite(req.user!.companyId, String(req.params.id), input);
    res.json({ site });
  } catch (err) {
    next(err);
  }
}

export async function handleToggleSiteStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const { isActive } = statusToggleSchema.parse(req.body);
    const site = await orgService.setSiteStatus(req.user!.companyId, String(req.params.id), isActive);
    res.json({ site });
  } catch (err) {
    next(err);
  }
}

export async function handleListLocations(req: Request, res: Response, next: NextFunction) {
  try {
    const includeInactive = req.query.includeInactive === 'true';
    const locations = await orgService.listLocationsForSite(
      req.user!.companyId,
      String(req.params.siteId),
      includeInactive,
    );
    res.json({ locations });
  } catch (err) {
    next(err);
  }
}

export async function handleCreateLocation(req: Request, res: Response, next: NextFunction) {
  try {
    const input = createLocationSchema.parse(req.body);
    const location = await orgService.createLocation(
      req.user!.companyId,
      String(req.params.siteId),
      input,
      { role: req.user!.role, siteIds: req.user!.siteIds },
    );
    res.status(201).json({ location });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateLocation(req: Request, res: Response, next: NextFunction) {
  try {
    const input = updateLocationSchema.parse(req.body);
    const location = await orgService.updateLocation(
      req.user!.companyId,
      String(req.params.id),
      input,
      { role: req.user!.role, siteIds: req.user!.siteIds },
    );
    res.json({ location });
  } catch (err) {
    next(err);
  }
}

export async function handleToggleLocationStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const { isActive } = statusToggleSchema.parse(req.body);
    const location = await orgService.setLocationStatus(
      req.user!.companyId,
      String(req.params.id),
      isActive,
      { role: req.user!.role, siteIds: req.user!.siteIds },
    );
    res.json({ location });
  } catch (err) {
    next(err);
  }
}

export async function handleListUsers(req: Request, res: Response, next: NextFunction) {
  try {
    const includeInactive = req.query.includeInactive !== 'false';
    const users = await orgService.listUsers(req.user!.companyId, includeInactive);
    res.json({ users });
  } catch (err) {
    next(err);
  }
}

export async function handleGetUser(req: Request, res: Response, next: NextFunction) {
  try {
    const user = await orgService.getUserById(req.user!.companyId, String(req.params.id));
    res.json({ user });
  } catch (err) {
    next(err);
  }
}

export async function handleCreateUser(req: Request, res: Response, next: NextFunction) {
  try {
    const input = createUserSchema.parse(req.body);
    const user = await orgService.createUser(req.user!.companyId, input);
    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
}

export async function handleUpdateUser(req: Request, res: Response, next: NextFunction) {
  try {
    const input = updateUserSchema.parse(req.body);
    const user = await orgService.updateUser(req.user!.companyId, String(req.params.id), input);
    res.json({ user });
  } catch (err) {
    next(err);
  }
}

export async function handleToggleUserStatus(req: Request, res: Response, next: NextFunction) {
  try {
    const { isActive } = statusToggleSchema.parse(req.body);
    const user = await orgService.setUserStatus(
      req.user!.companyId,
      String(req.params.id),
      isActive,
      req.user!.id,
    );
    res.json({ user });
  } catch (err) {
    next(err);
  }
}
