import path from 'path';
import { mkdir, readFile, rename, writeFile } from 'fs/promises';
import type { ProjectInput } from '../../shared/types/api';
import { newProjectId, toProject, toSummary, type ProjectRepository, type StoredProject } from './types';

/**
 * 本地文件存储：项目写到 backend/data/projects.json。
 * 默认就走这里，只有在设置了 DATABASE_URL 时才切换到 Postgres（见 repositories/index.ts）。
 */
const DATA_DIR = process.env.DATA_DIR?.trim() || path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'projects.json');

interface FileShape {
  version: 1;
  projects: StoredProject[];
}

let cache: StoredProject[] | null = null;
/** 串行化写入，避免并发保存互相覆盖 */
let writeChain: Promise<void> = Promise.resolve();

async function load(): Promise<StoredProject[]> {
  if (cache) return cache;
  try {
    const raw = await readFile(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw) as FileShape;
    cache = Array.isArray(parsed.projects) ? parsed.projects : [];
  } catch {
    cache = [];
  }
  return cache;
}

async function persist(projects: StoredProject[]): Promise<void> {
  cache = projects;
  const body: FileShape = { version: 1, projects };
  writeChain = writeChain.catch(() => undefined).then(async () => {
    await mkdir(DATA_DIR, { recursive: true });
    const tmp = `${DATA_FILE}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(body, null, 2), 'utf8');
    await rename(tmp, DATA_FILE);
  });
  await writeChain;
}

function sortByUpdated(projects: StoredProject[]): StoredProject[] {
  return [...projects].sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

function emptySources(): Array<{ title: string; url: string }> {
  return [];
}

export const fileProjectRepository: ProjectRepository = {
  async list(userId: string) {
    return sortByUpdated((await load()).filter((item) => item.userId === userId)).map(toSummary);
  },

  async get(userId: string, id: string) {
    const found = (await load()).find((item) => item.id === id && item.userId === userId);
    return found ? toProject(found) : null;
  },

  async create(userId: string, input: ProjectInput) {
    const now = new Date().toISOString();
    const stored: StoredProject = {
      id: newProjectId(),
      userId,
      name: input.name,
      outlineText: input.outlineText,
      references: input.references ?? '',
      slides: input.slides,
      themeId: input.themeId,
      aspect: input.aspect,
      status: input.status,
      exportCount: 0,
      sources: input.sources ?? emptySources(),
      createdAt: now,
      updatedAt: now,
    };
    await persist([stored, ...(await load())]);
    return toProject(stored);
  },

  async update(userId: string, id: string, input: ProjectInput) {
    const projects = await load();
    const index = projects.findIndex((item) => item.id === id && item.userId === userId);
    if (index < 0) return null;
    const next: StoredProject = {
      ...projects[index],
      name: input.name,
      outlineText: input.outlineText,
      references: input.references ?? projects[index].references ?? '',
      slides: input.slides,
      themeId: input.themeId,
      aspect: input.aspect,
      status: input.status,
      sources: input.sources ?? projects[index].sources ?? emptySources(),
      updatedAt: new Date().toISOString(),
    };
    const list = [...projects];
    list[index] = next;
    await persist(list);
    return toProject(next);
  },

  async markExported(userId: string, id: string) {
    const projects = await load();
    const index = projects.findIndex((item) => item.id === id && item.userId === userId);
    if (index < 0) return null;
    const next: StoredProject = {
      ...projects[index],
      status: 'exported',
      exportCount: projects[index].exportCount + 1,
      updatedAt: new Date().toISOString(),
    };
    const list = [...projects];
    list[index] = next;
    await persist(list);
    return toProject(next);
  },

  async remove(userId: string, id: string) {
    const projects = await load();
    const next = projects.filter((item) => !(item.id === id && item.userId === userId));
    if (next.length === projects.length) return false;
    await persist(next);
    return true;
  },
};
