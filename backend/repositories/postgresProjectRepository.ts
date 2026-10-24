import { desc, eq, sql } from 'drizzle-orm';
import { db } from '../db';
import { projects, ProjectRow } from '../db/schema';
import type { ProjectRepository } from './types';
import type { AspectRatio, Project, ProjectInput, ProjectStatus, ProjectSummary } from '../../shared/types/api';

function toProject(row: ProjectRow): Project {
  return {
    id: row.id,
    name: row.name,
    outlineText: row.outlineText,
    slides: row.slides,
    themeId: row.themeId,
    aspect: row.aspect as AspectRatio,
    status: row.status as ProjectStatus,
    exportCount: row.exportCount,
    sources: row.sources ?? [],
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toSummary(row: ProjectRow): ProjectSummary {
  return {
    id: row.id,
    name: row.name,
    status: row.status as ProjectStatus,
    themeId: row.themeId,
    aspect: row.aspect as AspectRatio,
    slideCount: row.slides.length,
    firstTitle: row.slides[0]?.title || '',
    exportCount: row.exportCount,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export const postgresProjectRepository: ProjectRepository = {
  async list(): Promise<ProjectSummary[]> {
    const rows = await db.select().from(projects).orderBy(desc(projects.updatedAt));
    return rows.map(toSummary);
  },

  async get(id: string): Promise<Project | null> {
    const rows = await db.select().from(projects).where(eq(projects.id, id)).limit(1);
    return rows[0] ? toProject(rows[0]) : null;
  },

  async create(input: ProjectInput): Promise<Project> {
    const id = `prj_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const rows = await db.insert(projects).values({ id, ...input }).returning();
    return toProject(rows[0]);
  },

  async update(id: string, input: ProjectInput): Promise<Project | null> {
    const rows = await db
      .update(projects)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(projects.id, id))
      .returning();
    return rows[0] ? toProject(rows[0]) : null;
  },

  async markExported(id: string): Promise<Project | null> {
    const rows = await db
      .update(projects)
      .set({ status: 'exported', exportCount: sql`${projects.exportCount} + 1`, updatedAt: new Date() })
      .where(eq(projects.id, id))
      .returning();
    return rows[0] ? toProject(rows[0]) : null;
  },

  async remove(id: string): Promise<boolean> {
    const rows = await db.delete(projects).where(eq(projects.id, id)).returning({ id: projects.id });
    return rows.length > 0;
  },
};
