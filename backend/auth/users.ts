import path from 'path';
import { mkdir, readFile, rename, writeFile } from 'fs/promises';
import bcrypt from 'bcryptjs';

export type UserRole = 'admin' | 'user';

export interface StoredUser {
  id: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  email: string;
  role: UserRole;
}

const DATA_DIR = process.env.DATA_DIR?.trim() || path.join(__dirname, '..', 'data');
const USER_FILE = path.join(DATA_DIR, 'users.json');

let cache: StoredUser[] | null = null;
let writeChain: Promise<void> = Promise.resolve();

async function load(): Promise<StoredUser[]> {
  if (cache) return cache;
  try {
    const raw = await readFile(USER_FILE, 'utf8');
    const parsed = JSON.parse(raw) as { users?: StoredUser[] };
    cache = Array.isArray(parsed.users) ? parsed.users : [];
  } catch {
    cache = [];
  }
  return cache;
}

async function persist(users: StoredUser[]): Promise<void> {
  cache = users;
  const body = { version: 1, users };
  writeChain = writeChain.then(async () => {
    await mkdir(DATA_DIR, { recursive: true });
    const tmp = `${USER_FILE}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(body, null, 2), 'utf8');
    await rename(tmp, USER_FILE);
  });
  await writeChain;
}

export function toPublicUser(user: StoredUser): PublicUser {
  return { id: user.id, email: user.email, role: user.role };
}

export async function countUsers(): Promise<number> {
  return (await load()).length;
}

export async function findByEmail(email: string): Promise<StoredUser | null> {
  const normalized = email.trim().toLowerCase();
  return (await load()).find((user) => user.email === normalized) ?? null;
}

export async function findById(id: string): Promise<StoredUser | null> {
  return (await load()).find((user) => user.id === id) ?? null;
}

export async function createUser(email: string, password: string): Promise<StoredUser> {
  const normalized = email.trim().toLowerCase();
  const users = await load();
  if (users.some((user) => user.email === normalized)) {
    throw new Error('EMAIL_TAKEN');
  }
  const role: UserRole = users.length === 0 ? 'admin' : 'user';
  const user: StoredUser = {
    id: `usr_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
    email: normalized,
    passwordHash: await bcrypt.hash(password, 10),
    role,
    createdAt: new Date().toISOString(),
  };
  await persist([...users, user]);
  return user;
}

export async function verifyPassword(user: StoredUser, password: string): Promise<boolean> {
  return bcrypt.compare(password, user.passwordHash);
}
