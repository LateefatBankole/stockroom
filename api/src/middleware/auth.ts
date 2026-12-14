import { NextFunction, Request, Response } from 'express';
import { UserRole } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { verifyAuthToken } from '../lib/jwt';
import { UnauthorizedError } from '../lib/errors';

export interface AuthenticatedUser {
  id: string;
  companyId: string;
  email: string;
  fullName: string;
  role: UserRole;
  siteIds: string[];
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedError('Missing or invalid authorization header');
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw new UnauthorizedError('Missing token');
    }

    let payload;
    try {
      payload = verifyAuthToken(token);
    } catch {
      throw new UnauthorizedError('Invalid or expired token');
    }

    // Live check enforces R4 (same-day / immediate user switch-off) and multi-company active status
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        company: { select: { id: true, isActive: true } },
        userSites: { select: { siteId: true } },
      },
    });

    if (
      !user ||
      !user.isActive ||
      !user.company.isActive ||
      user.companyId !== payload.companyId ||
      user.tokenVersion !== payload.tokenVersion
    ) {
      throw new UnauthorizedError('User account is inactive or session revoked');
    }

    req.user = {
      id: user.id,
      companyId: user.companyId,
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      siteIds: user.userSites.map((us) => us.siteId),
    };

    next();
  } catch (err) {
    next(err);
  }
}
