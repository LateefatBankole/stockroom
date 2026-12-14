import { Router } from 'express';
import { authenticate } from '../../middleware/auth';
import { handleGetMe, handleLogin } from './auth.controller';

export const authRouter = Router();

authRouter.post('/login', handleLogin);
authRouter.get('/me', authenticate, handleGetMe);
