import { API_BASE_URL } from '@/config/constants';
import type { ApiEnvelope, EmphasisLevel, ParseResult, Project, ProjectInput, ProjectSummary, Slide } from '@shared/types/api';
import type { Theme } from '@shared/lib/themes';

function authHeader(): Record<string, string> {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(path.startsWith('/api/ai/') ? {} : authHeader()), ...(init?.headers || {}) },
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
  style?: string;
  /** 手动声明模型支持看图 */
  forceVision?: boolean;
  /** 生成前联网检索配置 */
  search?: { provider?: string; apiKey?: string; maxQueries?: number };
}

export interface AiGenerateResult {
  slides: Slide[];
  model: string;
  provider: string;
  style: string;
  warnings: string[];
  durationMs: number;
}

export interface AiRefinePatch {
  index: number;
  reason?: string;
  bullets?: string[];
  contentType?: string;
  layout?: string | null;
  graphic?: string | null;
  emphasis?: EmphasisLevel[];
}

export interface AiRefineResult {
  skipped: boolean;
  reason?: string;
  patches: AiRefinePatch[];
  warnings: string[];
  model?: string;
  durationMs?: number;
  reviewed?: number;
  skippedPages?: number;
}

export interface AiStreamHandlers {
  onSlide?: (slide: Slide, index: number, sourceId?: string) => void;
  onWarning?: (message: string) => void;
  onDone?: (info: { count: number; model: string; style: string; durationMs: number }) => void;
  onSources?: (sources: Array<{ title: string; url: string }>) => void;
}

export interface SearchProviderInfo {
  id: string;
  label: string;
  freeNote: string;
  docUrl: string;
}

export interface SearchHit {
  title: string;
  url: string;
  snippet: string;
}

interface AiStreamEvent {
  type: 'slide' | 'warning' | 'done' | 'error' | 'sources';
  sources?: Array<{ title: string; url: string }>;
  index?: number;
  slide?: Slide;
  sourceId?: string;
  message?: string;
  code?: string;
  count?: number;
  model?: string;
  style?: string;
  durationMs?: number;
}

export interface AuthUser {
  id: string;
  email: string;
  role: 'admin' | 'user';
}

export interface ServerThemeTemplate {
  theme: Theme;
  enabled: boolean;
  createdAt: string;
}

export const api = {
  auth: {
    register: (input: { email: string; password: string }) =>
      request<{ token: string; user: AuthUser }>('/api/auth/register', { method: 'POST', body: JSON.stringify(input) }),
    login: (input: { email: string; password: string }) =>
      request<{ token: string; user: AuthUser }>('/api/auth/login', { method: 'POST', body: JSON.stringify(input) }),
    me: () => request<{ user: AuthUser }>('/api/auth/me'),
  },

  templates: {
    listThemes: () => request<ServerThemeTemplate[]>('/api/templates/themes'),
    createTheme: (theme: Theme) =>
      request<ServerThemeTemplate>('/api/templates/themes', { method: 'POST', body: JSON.stringify(theme) }),
    setEnabled: (id: string, enabled: boolean) =>
      request<ServerThemeTemplate>(`/api/templates/themes/${id}`, { method: 'PATCH', body: JSON.stringify({ enabled }) }),
    removeTheme: (id: string) =>
      request<{ id: string }>(`/api/templates/themes/${id}`, { method: 'DELETE' }),
  },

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
    generateSlides: (input: AiCredential & { outlineText: string; slides?: Slide[]; references?: string; maxSlides?: number; aspect?: string }, signal?: AbortSignal) =>
      request<AiGenerateResult>('/api/ai/generate', { method: 'POST', body: JSON.stringify(input), signal }),

    /** 逐页流式生成：每收到一页调用一次 onSlide */
    generateSlidesStream: async (
      input: AiCredential & { outlineText: string; slides?: Slide[]; references?: string; maxSlides?: number; aspect?: string },
      handlers: AiStreamHandlers,
      signal?: AbortSignal,
    ): Promise<void> => {
      const res = await fetch(`${API_BASE_URL}/api/ai/generate/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
        signal,
      });

      if (!res.ok || !res.body) {
        let message = `请求失败 (${res.status})`;
        try {
          const body = (await res.json()) as { error?: { message?: string } };
          if (body?.error?.message) message = body.error.message;
        } catch {
          // 响应不是 JSON 时保留状态码提示
        }
        throw new Error(message);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let failure: Error | null = null;
      let completed = false;

      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let boundary = buffer.indexOf('\n\n');
          while (boundary >= 0) {
            const chunk = buffer.slice(0, boundary);
            buffer = buffer.slice(boundary + 2);
            boundary = buffer.indexOf('\n\n');

            for (const line of chunk.split('\n')) {
              const trimmed = line.trim();
              if (!trimmed.startsWith('data:')) continue;
              const payload = trimmed.slice(5).trim();
              if (!payload) continue;

              const event = JSON.parse(payload) as AiStreamEvent;
              if (event.type === 'slide' && event.slide) {
                handlers.onSlide?.(event.slide, event.index ?? 0, event.sourceId);
              } else if (event.type === 'sources' && event.sources) {
                handlers.onSources?.(event.sources);
              } else if (event.type === 'warning' && event.message) {
                handlers.onWarning?.(event.message);
              } else if (event.type === 'done') {
                completed = true;
                handlers.onDone?.({
                  count: event.count ?? 0,
                  model: event.model ?? '',
                  style: event.style ?? '',
                  durationMs: event.durationMs ?? 0,
                });
              } else if (event.type === 'error') {
                throw new Error(event.message || 'AI 生成失败');
              }
            }
          }
        }
      } catch (err) {
        failure = err instanceof Error ? err : new Error(String(err));
        await reader.cancel().catch(() => undefined);
      }

      if (failure) throw failure;
      if (!completed) throw new Error('连接中断，生成尚未完成');
    },

    listSearchProviders: () => request<SearchProviderInfo[]>('/api/ai/search/providers'),

    testSearch: (input: { provider: string; apiKey?: string; query: string }) =>
      request<{ provider: string; hits: SearchHit[] }>('/api/ai/search', {
        method: 'POST',
        body: JSON.stringify(input),
      }),

    /** 拉取该供应商实际可用的模型列表 */
    listModels: (input: AiCredential) =>
      request<{ provider: string; models: string[] }>('/api/ai/models', {
        method: 'POST',
        body: JSON.stringify({ provider: input.provider, apiKey: input.apiKey }),
      }),

    /** 第二轮视觉复核：把每页截图发给视觉模型，拿回修好的补丁 */
    refine: (input: AiCredential & { slides: Slide[]; images: Array<{ index: number; dataUrl: string }>; maxPages?: number }, signal?: AbortSignal) =>
      request<AiRefineResult>('/api/ai/refine', {
        method: 'POST',
        body: JSON.stringify(input),
        signal,
      }),

    ping: (input: AiCredential) =>
      request<{ content: string; model: string }>('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ ...input, messages: [{ role: 'user', content: '回复两个字：正常' }] }),
      }),
  },
};
