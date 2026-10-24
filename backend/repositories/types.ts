import type { AspectRatio, Project, ProjectInput, ProjectStatus, ProjectSummary, Slide } from '../../shared/types/api';

/** 项目持久化接口：文件存储与 Postgres 两种实现共用 */
export interface ProjectRepository {
  list(): Promise<ProjectSummary[]>;
  get(id: string): Promise<Project | null>;
  create(input: ProjectInput): Promise<Project>;
  update(id: string, input: ProjectInput): Promise<Project | null>;
  markExported(id: string): Promise<Project | null>;
  remove(id: string): Promise<boolean>;
}

export interface StoredProject {
  id: string;
  name: string;
  outlineText: string;
  slides: Slide[];
  themeId: string;
  aspect: AspectRatio;
  status: ProjectStatus;
  exportCount: number;
  sources: Array<{ title: string; url: string }>;
  createdAt: string;
  updatedAt: string;
}

export function toProject(stored: StoredProject): Project {
  return {
    id: stored.id,
    name: stored.name,
    outlineText: stored.outlineText,
    slides: stored.slides,
    themeId: stored.themeId,
    aspect: stored.aspect,
    status: stored.status,
    exportCount: stored.exportCount,
    sources: stored.sources,
    createdAt: stored.createdAt,
    updatedAt: stored.updatedAt,
  };
}

export function toSummary(stored: StoredProject): ProjectSummary {
  return {
    id: stored.id,
    name: stored.name,
    status: stored.status,
    themeId: stored.themeId,
    aspect: stored.aspect,
    slideCount: stored.slides.length,
    firstTitle: stored.slides[0]?.title || '',
    exportCount: stored.exportCount,
    updatedAt: stored.updatedAt,
  };
}

export function newProjectId(): string {
  return `prj_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
