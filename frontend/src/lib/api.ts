import { API_BASE_URL } from '@/config/constants';
import type { ApiEnvelope, ParseResult, Project, ProjectInput, ProjectSummary } from '@shared/types/api';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
  });
  let body: ApiEnvelope<T> | null = null;
  try {
    body = (await res.json()) as ApiEnvelope<T>;
  } catch {
    body = null;
  }
  if (!res.ok || !body || !body.success) {
    throw new Error(body?.error?.message || `请求失败 (${res.status})`);
  }
  return body.data;
}

export const api = {
  parseOutline: (text: string) =>
    request<ParseResult>('/api/outlines/parse', { method: 'POST', body: JSON.stringify({ text }) }),
  listProjects: () => request<ProjectSummary[]>('/api/projects'),
  getProject: (id: string) => request<Project>(`/api/projects/${id}`),
  createProject: (input: ProjectInput) =>
    request<Project>('/api/projects', { method: 'POST', body: JSON.stringify(input) }),
  updateProject: (id: string, input: ProjectInput) =>
    request<Project>(`/api/projects/${id}`, { method: 'PUT', body: JSON.stringify(input) }),
  markExported: (id: string) => request<Project>(`/api/projects/${id}/exported`, { method: 'POST' }),
  deleteProject: (id: string) => request<{ id: string }>(`/api/projects/${id}`, { method: 'DELETE' }),
};
