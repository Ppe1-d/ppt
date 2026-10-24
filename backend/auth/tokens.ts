import jwt from 'jsonwebtoken';
import type { UserRole } from './users';

const DEV_SECRET = 'dev-only-secret-change-me';

export interface TokenPayload {
  sub: string;
  email: string;
  role: UserRole;
}

function secret(): string {
  const value = process.env.JWT_SECRET?.trim();
  if (value) return value;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET is required in production');
  }
  return DEV_SECRET;
}

export function signToken(payload: TokenPayload): string {
  return jwt.sign(payload, secret(), { expiresIn: '7d' });
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    const decoded = jwt.verify(token, secret()) as TokenPayload;
    if (!decoded?.sub) return null;
    return decoded;
  } catch {
    return null;
  }
}
