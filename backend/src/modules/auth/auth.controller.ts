import { NextFunction, Request, Response } from 'express';
import { loginSchema } from './auth.schemas';
import { getCurrentUserProfile, loginUser } from './auth.service';

export async function handleLogin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = loginSchema.parse(req.body);
    const result = await loginUser(input);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function handleGetMe(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const profile = await getCurrentUserProfile(req.user!.id, req.user!.companyId);
    res.json({ user: profile });
  } catch (err) {
    next(err);
  }
}
