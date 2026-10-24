import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AppError } from '../middleware/errorHandler';
import { requireAuth } from '../middleware/auth';
import { createUser, findByEmail, findById, toPublicUser, verifyPassword } from '../auth/users';
import { signToken } from '../auth/tokens';

const router = Router();

const credentialsSchema = z.object({
  email: z.string().trim().email().max(200),
  password: z.string().min(8).max(200),
});

router.post('/register', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = credentialsSchema.parse(req.body);
    let user;
    try {
      user = await createUser(input.email, input.password);
    } catch (err) {
      if (err instanceof Error && err.message === 'EMAIL_TAKEN') {
        throw new AppError('该邮箱已注册', 409, 'EMAIL_TAKEN');
      }
      throw err;
    }
    const token = signToken({ sub: user.id, email: user.email, role: user.role });
    res.status(201).json({ success: true, data: { token, user: toPublicUser(user) } });
  } catch (err) {
    next(err);
  }
});

router.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = credentialsSchema.parse(req.body);
    const user = await findByEmail(input.email);
    if (!user || !(await verifyPassword(user, input.password))) {
      throw new AppError('邮箱或密码不正确', 401, 'INVALID_CREDENTIALS');
    }
    const token = signToken({ sub: user.id, email: user.email, role: user.role });
    res.json({ success: true, data: { token, user: toPublicUser(user) } });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const user = await findById(req.user!.id);
    if (!user) throw new AppError('账号不存在', 401, 'UNAUTHORIZED');
    res.json({ success: true, data: { user: toPublicUser(user) } });
  } catch (err) {
    next(err);
  }
});

export default router;
