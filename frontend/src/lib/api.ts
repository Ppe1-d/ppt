import { API_BASE_URL } from '@/config/constants';
import type { ApiEnvelope, ParseResult, Project, ProjectInput, ProjectSummary, Slide } from '@shared/types/api';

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

export interface AiProviderInfo {
  id: string;
  label: string;
  defaultModel: string;
  models: string[];
  /** 只表示服务端环境变量里是否配了密钥；为 false 时用户自带密钥依然可用 */
  configured: boolean;
}

export interface AiCredential {
  provider?: string;
  model?: string;
  apiKey?: string;
}

export interface AiGenerateResult {
  slides: Slide[];
  model: string;
  provider: string;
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

  ai: {
    listProviders: () => request<AiProviderInfo[]>('/api/ai/providers'),
    generateSlides: (input: AiCredential & { outlineText: string; maxSlides?: number }, signal?: AbortSignal) =>
      request<AiGenerateResult>('/api/ai/generate', { method: 'POST', body: JSON.stringify(input), signal }),
    ping: (input: AiCredential) =>
      request<{ content: string; model: string }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ ...input, messages: [{ role: 'user', content: '回复两个字：正常' }] }),
      }),
  },
};
