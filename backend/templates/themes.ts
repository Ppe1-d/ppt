import path from 'path';
import { mkdir, readFile, rename, writeFile } from 'fs/promises';
import type { Theme, ThemeScene } from '../../shared/lib/themes';

export interface ThemeTemplateRecord {
  theme: Theme;
  enabled: boolean;
  createdBy: string;
  createdAt: string;
}

const DATA_DIR = process.env.DATA_DIR?.trim() || path.join(__dirname, '..', 'data');
const THEME_FILE = path.join(DATA_DIR, 'themes.json');

let cache: ThemeTemplateRecord[] | null = null;
let writeChain: Promise<void> = Promise.resolve();

async function load(): Promise<ThemeTemplateRecord[]> {
  if (cache) return cache;
  try {
    const raw = await readFile(THEME_FILE, 'utf8');
    const parsed = JSON.parse(raw) as { templates?: ThemeTemplateRecord[] };
    cache = Array.isArray(parsed.templates) ? parsed.templates : [];
  } catch {
    cache = [];
  }
  return cache;
}

async function persist(records: ThemeTemplateRecord[]): Promise<void> {
  cache = records;
  const body = { version: 1, templates: records };
  writeChain = writeChain.then(async () => {
    await mkdir(DATA_DIR, { recursive: true });
    const tmp = `${THEME_FILE}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(body, null, 2), 'utf8');
    await rename(tmp, THEME_FILE);
  });
  await writeChain;
}

export async function listThemeTemplates(onlyEnabled: boolean): Promise<ThemeTemplateRecord[]> {
  const records = await load();
  return onlyEnabled ? records.filter((record) => record.enabled) : records;
}

export async function addThemeTemplate(
  theme: Theme,
  createdBy: string,
): Promise<ThemeTemplateRecord> {
  const records = await load();
  if (records.some((record) => record.theme.id === theme.id)) {
    throw new Error('THEME_ID_TAKEN');
  }
  const record: ThemeTemplateRecord = {
    theme,
    enabled: true,
    createdBy,
    createdAt: new Date().toISOString(),
  };
  await persist([...records, record]);
  return record;
}

export async function setThemeEnabled(id: string, enabled: boolean): Promise<ThemeTemplateRecord | null> {
  const records = await load();
  const index = records.findIndex((record) => record.theme.id === id);
  if (index < 0) return null;
  const next = [...records];
  next[index] = { ...records[index], enabled };
  await persist(next);
  return next[index];
}

export async function removeThemeTemplate(id: string): Promise<boolean> {
  const records = await load();
  const next = records.filter((record) => record.theme.id !== id);
  if (next.length === records.length) return false;
  await persist(next);
  return true;
}

export const THEME_SCENES: ThemeScene[] = ['business', 'academic', 'creative', 'minimal'];
