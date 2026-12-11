import { UserRole } from '@prisma/client';
import { prisma } from '../../lib/prisma';
import { hashPassword } from '../../lib/password';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../lib/errors';
import {
  CreateLocationInput,
  CreateSiteInput,
  CreateUserInput,
  UpdateCompanyInput,
  UpdateLocationInput,
  UpdateSiteInput,
  UpdateUserInput,
} from './organisation.schemas';

const userPublicSelect = {
  id: true,
  companyId: true,
  email: true,
  employeeCode: true,
  fullName: true,
  phone: true,
  role: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
  userSites: {
    include: {
      site: {
        select: {
          id: true,
          code: true,
          name: true,
          type: true,
          isActive: true,
        },
      },
    },
  },
};

function formatUserResponse<
  T extends {
    userSites: Array<{
      site: { id: string; code: string; name: string; type: string; isActive: boolean };
    }>;
  },
>(user: T) {
  const { userSites, ...rest } = user;
  return {
    ...rest,
    sites: userSites.map((us) => us.site),
  };
}

export async function getCompanyDetails(companyId: string) {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
  });
  if (!company) {
    throw new NotFoundError('Not found');
  }
  return company;
}

export async function updateCompanyDetails(companyId: string, input: UpdateCompanyInput) {
  const existing = await prisma.company.findUnique({ where: { id: companyId } });
  if (!existing) {
    throw new NotFoundError('Not found');
  }
  return prisma.company.update({
    where: { id: companyId },
    data: input,
  });
}

export async function listSites(companyId: string, includeInactive = false) {
  return prisma.site.findMany({
    where: {
      companyId,
      ...(includeInactive ? {} : { isActive: true }),
    },
    include: {
      _count: {
        select: {
          locations: { where: { isActive: true } },
          userSites: true,
        },
      },
    },
    orderBy: [{ type: 'asc' }, { name: 'asc' }],
  });
}

export async function getSiteById(companyId: string, siteId: string) {
  const site = await prisma.site.findFirst({
    where: { id: siteId, companyId },
    include: {
      locations: {
        orderBy: { code: 'asc' },
      },
    },
  });
  if (!site) {
    throw new NotFoundError('Not found');
  }
  return site;
}

export async function createSite(companyId: string, input: CreateSiteInput) {
  return prisma.site.create({
    data: {
      companyId,
      code: input.code,
      name: input.name,
      type: input.type,
      address: input.address ?? null,
      phone: input.phone ?? null,
      gstin: input.gstin ?? null,
      drugLicenseNo: input.drugLicenseNo ?? null,
      is24Hours: input.is24Hours ?? false,
    },
  });
}

export async function updateSite(companyId: string, siteId: string, input: UpdateSiteInput) {
  const existing = await prisma.site.findFirst({
    where: { id: siteId, companyId },
  });
  if (!existing) {
    throw new NotFoundError('Not found');
  }
  return prisma.site.update({
    where: { id: siteId },
    data: input,
  });
}

export async function setSiteStatus(companyId: string, siteId: string, isActive: boolean) {
  const existing = await prisma.site.findFirst({
    where: { id: siteId, companyId },
  });
  if (!existing) {
    throw new NotFoundError('Not found');
  }
  return prisma.site.update({
    where: { id: siteId },
    data: { isActive },
  });
}

export async function listLocationsForSite(
  companyId: string,
  siteId: string,
  includeInactive = false,
) {
  const site = await prisma.site.findFirst({
    where: { id: siteId, companyId },
    select: { id: true },
  });
  if (!site) {
    throw new NotFoundError('Not found');
  }

  return prisma.location.findMany({
    where: {
      companyId,
      siteId,
      ...(includeInactive ? {} : { isActive: true }),
    },
    orderBy: { code: 'asc' },
  });
}

function assertSitePermission(
  actorRole: UserRole,
  actorSiteIds: string[],
  targetSiteId: string,
) {
  if (actorRole === UserRole.ADMINISTRATOR) {
    return;
  }
  if (!actorSiteIds.includes(targetSiteId)) {
    throw new ForbiddenError('You can only manage racks/bins at your assigned site(s)');
  }
}

export async function createLocation(
  companyId: string,
  siteId: string,
  input: CreateLocationInput,
  actor: { role: UserRole; siteIds: string[] },
) {
  const site = await prisma.site.findFirst({
    where: { id: siteId, companyId },
    select: { id: true },
  });
  if (!site) {
    throw new NotFoundError('Not found');
  }
  assertSitePermission(actor.role, actor.siteIds, siteId);

  return prisma.location.create({
    data: {
      companyId,
      siteId,
      code: input.code,
      name: input.name,
      zone: input.zone ?? null,
    },
  });
}

export async function updateLocation(
  companyId: string,
  locationId: string,
  input: UpdateLocationInput,
  actor: { role: UserRole; siteIds: string[] },
) {
  const location = await prisma.location.findFirst({
    where: { id: locationId, companyId },
  });
  if (!location) {
    throw new NotFoundError('Not found');
  }
  assertSitePermission(actor.role, actor.siteIds, location.siteId);

  return prisma.location.update({
    where: { id: locationId },
    data: input,
  });
}

export async function setLocationStatus(
  companyId: string,
  locationId: string,
  isActive: boolean,
  actor: { role: UserRole; siteIds: string[] },
) {
  const location = await prisma.location.findFirst({
    where: { id: locationId, companyId },
  });
  if (!location) {
    throw new NotFoundError('Not found');
  }
  assertSitePermission(actor.role, actor.siteIds, location.siteId);

  return prisma.location.update({
    where: { id: locationId },
    data: { isActive },
  });
}

async function verifyCompanySitesExist(companyId: string, siteIds: string[]) {
  const uniqueIds = Array.from(new Set(siteIds));
  const sites = await prisma.site.findMany({
    where: {
      companyId,
      id: { in: uniqueIds },
    },
    select: { id: true },
  });
  if (sites.length !== uniqueIds.length) {
    throw new BadRequestError('One or more selected sites do not belong to this company');
  }
  return uniqueIds;
}

export async function listUsers(companyId: string, includeInactive = true) {
  const users = await prisma.user.findMany({
    where: {
      companyId,
      ...(includeInactive ? {} : { isActive: true }),
    },
    select: userPublicSelect,
    orderBy: [{ isActive: 'desc' }, { fullName: 'asc' }],
  });
  return users.map(formatUserResponse);
}

export async function getUserById(companyId: string, userId: string) {
  const user = await prisma.user.findFirst({
    where: { id: userId, companyId },
    select: userPublicSelect,
  });
  if (!user) {
    throw new NotFoundError('Not found');
  }
  return formatUserResponse(user);
}

export async function createUser(companyId: string, input: CreateUserInput) {
  const validSiteIds = await verifyCompanySitesExist(companyId, input.siteIds);
  const passwordHash = await hashPassword(input.password);

  const created = await prisma.user.create({
    data: {
      companyId,
      email: input.email,
      employeeCode: input.employeeCode ?? null,
      fullName: input.fullName,
      phone: input.phone ?? null,
      passwordHash,
      role: input.role,
      userSites: {
        create: validSiteIds.map((siteId) => ({
          companyId,
          siteId,
        })),
      },
    },
    select: userPublicSelect,
  });

  return formatUserResponse(created);
}

export async function updateUser(companyId: string, userId: string, input: UpdateUserInput) {
  const existing = await prisma.user.findFirst({
    where: { id: userId, companyId },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError('Not found');
  }

  let validSiteIds: string[] | undefined;
  if (input.siteIds) {
    validSiteIds = await verifyCompanySitesExist(companyId, input.siteIds);
  }

  const passwordHash = input.password ? await hashPassword(input.password) : undefined;

  const updated = await prisma.$transaction(async (tx) => {
    if (validSiteIds) {
      await tx.userSite.deleteMany({
        where: { userId, companyId },
      });
      await tx.userSite.createMany({
        data: validSiteIds.map((siteId) => ({
          companyId,
          userId,
          siteId,
        })),
      });
    }

    return tx.user.update({
      where: { id: userId },
      data: {
        ...(input.employeeCode !== undefined ? { employeeCode: input.employeeCode } : {}),
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(passwordHash ? { passwordHash, tokenVersion: { increment: 1 } } : {}),
      },
      select: userPublicSelect,
    });
  });

  return formatUserResponse(updated);
}

export async function setUserStatus(
  companyId: string,
  targetUserId: string,
  isActive: boolean,
  actorUserId: string,
) {
  if (!isActive && targetUserId === actorUserId) {
    throw new BadRequestError('You cannot deactivate your own active session');
  }

  const existing = await prisma.user.findFirst({
    where: { id: targetUserId, companyId },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError('Not found');
  }

  const updated = await prisma.user.update({
    where: { id: targetUserId },
    data: {
      isActive,
      // Increment tokenVersion on deactivation so existing tokens are invalidated immediately (BRD R4)
      ...(isActive ? {} : { tokenVersion: { increment: 1 } }),
    },
    select: userPublicSelect,
  });

  return formatUserResponse(updated);
}
