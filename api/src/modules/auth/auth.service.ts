import { prisma } from '../../lib/prisma';
import { verifyPassword } from '../../lib/password';
import { signAuthToken } from '../../lib/jwt';
import { UnauthorizedError } from '../../lib/errors';
import { LoginInput } from './auth.schemas';

export async function loginUser(input: LoginInput) {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    include: {
      company: {
        select: {
          id: true,
          code: true,
          name: true,
          isActive: true,
        },
      },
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
    },
  });

  if (!user) {
    throw new UnauthorizedError('Invalid email or password');
  }

  if (!user.isActive || !user.company.isActive) {
    throw new UnauthorizedError('This account has been deactivated. Contact your administrator.');
  }

  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const token = signAuthToken({
    sub: user.id,
    companyId: user.companyId,
    role: user.role,
    tokenVersion: user.tokenVersion,
  });

  return {
    token,
    accessToken: token,
    user: {
      id: user.id,
      email: user.email,
      employeeCode: user.employeeCode,
      fullName: user.fullName,
      role: user.role,
      companyId: user.companyId,
      companyName: user.company.name,
      companyCode: user.company.code,
      sites: user.userSites
        .map((us) => us.site)
        .filter((s) => s.isActive),
    },
  };
}

export async function getCurrentUserProfile(userId: string, companyId: string) {
  const user = await prisma.user.findFirst({
    where: { id: userId, companyId, isActive: true },
    include: {
      company: {
        select: {
          id: true,
          code: true,
          name: true,
          nearExpiryDaysDefault: true,
        },
      },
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
    },
  });

  if (!user) {
    throw new UnauthorizedError('Session invalid');
  }

  return {
    id: user.id,
    email: user.email,
    employeeCode: user.employeeCode,
    fullName: user.fullName,
    role: user.role,
    companyId: user.companyId,
    companyName: user.company.name,
    companyCode: user.company.code,
    sites: user.userSites.map((us) => us.site).filter((s) => s.isActive),
  };
}
