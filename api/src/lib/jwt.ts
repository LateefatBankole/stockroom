import jwt, { SignOptions } from 'jsonwebtoken';
import { UserRole } from '@prisma/client';
import { env } from '../config/env';

export interface AuthTokenPayload {
  sub: string;
  companyId: string;
  role: UserRole;
  tokenVersion: number;
}

export function signAuthToken(payload: AuthTokenPayload): string {
  const options: SignOptions = {
    expiresIn: env.jwtExpiresIn as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, env.jwtSecret, options);
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  const decoded = jwt.verify(token, env.jwtSecret);
  if (typeof decoded === 'string' || !decoded.sub || !decoded.companyId || !decoded.role) {
    throw new Error('Invalid token payload');
  }
  return {
    sub: String(decoded.sub),
    companyId: String(decoded.companyId),
    role: decoded.role as UserRole,
    tokenVersion: Number(decoded.tokenVersion ?? 1),
  };
}
