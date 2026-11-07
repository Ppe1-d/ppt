import { and, desc, eq, sql } from 'drizzle-orm';
import { db } from '../db';
import { projects, ProjectRow } from '../db/schema';
import type { ProjectRepository } from './types';
import type { AspectRatio, Project, ProjectInput, ProjectStatus, ProjectSummary } from '../../shared/types/api';

function toProject(row: ProjectRow): Project {
  return {
    id: row.id,
    name: row.name,
    outlineText: row.outlineText,
    references: row.references,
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
  async list(userId: string): Promise<ProjectSummary[]> {
    const rows = await db.select().from(projects).where(eq(projects.userId, userId)).orderBy(desc(projects.updatedAt));
    return rows.map(toSummary);
  },

  async get(userId: string, id: string): Promise<Project | null> {
    const rows = await db.select().from(projects).where(and(eq(projects.id, id), eq(projects.userId, userId))).limit(1);
    return rows[0] ? toProject(rows[0]) : null;
  },

  async create(userId: string, input: ProjectInput): Promise<Project> {
    const id = `prj_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const rows = await db.insert(projects).values({ id, userId, ...input }).returning();
    return toProject(rows[0]);
  },

  async update(userId: string, id: string, input: ProjectInput): Promise<Project | null> {
    const rows = await db
      .update(projects)
      .set({ ...input, updatedAt: new Date() })
      .where(and(eq(projects.id, id), eq(projects.userId, userId)))
      .returning();
    return rows[0] ? toProject(rows[0]) : null;
  },

  async markExported(userId: string, id: string): Promise<Project | null> {
    const rows = await db
      .update(projects)
      .set({ status: 'exported', exportCount: sql`${projects.exportCount} + 1`, updatedAt: new Date() })
      .where(and(eq(projects.id, id), eq(projects.userId, userId)))
      .returning();
    return rows[0] ? toProject(rows[0]) : null;
  },

  async remove(userId: string, id: string): Promise<boolean> {
    const rows = await db.delete(projects).where(and(eq(projects.id, id), eq(projects.userId, userId))).returning({ id: projects.id });
    return rows.length > 0;
  },
};
