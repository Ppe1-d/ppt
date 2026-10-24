import type { ProjectRepository } from './types';
import { fileProjectRepository } from './fileProjectRepository';

/**
 * 存储选择：设置 DATABASE_URL 时用 Postgres，否则落到本地 JSON 文件。
 * Postgres 模块按需动态导入，这样没有数据库时不会在 import 期就抛错。
 */
export async function getProjectRepository(): Promise<ProjectRepository> {
  if (process.env.DATABASE_URL?.trim()) {
    const { postgresProjectRepository } = await import('./postgresProjectRepository');
    return postgresProjectRepository;
  }
  return fileProjectRepository;
}

export type { ProjectRepository };
