import type { Request, Response, NextFunction } from 'express';
import { AppError } from './errorHandler';
import { verifyToken } from '../auth/tokens';
import type { UserRole } from '../auth/users';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: { id: string; email: string; role: UserRole };
    }
  }
}

function readToken(req: Request): string | null {
  const header = req.get('authorization');
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

/** 必须有有效 token，否则 401 */
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = readToken(req);
  const payload = token ? verifyToken(token) : null;
  if (!payload) {
    next(new AppError('请先登录', 401, 'UNAUTHORIZED'));
    return;
  }
  req.user = { id: payload.sub, email: payload.email, role: payload.role };
  next();
}

/** 需要管理员角色 */
export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.user?.role !== 'admin') {
      next(new AppError('需要管理员权限', 403, 'FORBIDDEN'));
      return;
    }
    next();
  });
}

export function currentUserId(req: Request): string {
  if (!req.user) throw new AppError('请先登录', 401, 'UNAUTHORIZED');
  return req.user.id;
}
