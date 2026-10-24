import { AppError } from '../middleware/errorHandler';
import type { ResolvedProvider } from './providers';

export type ChatContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  /** 纯文本用 string；视觉复核用 parts 数组（OpenAI 兼容格式） */
  content: string | ChatContentPart[];
}

export interface ChatOptions {
  provider: ResolvedProvider;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}

export interface ChatUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
}

export interface ChatResult {
  provider: string;
  model: string;
  content: string;
  finishReason: string | null;
  usage?: ChatUsage;
}

function buildBody(options: ChatOptions, stream: boolean) {
  return {
    model: options.provider.model,
    messages: options.messages,
    stream,
    ...(options.temperature !== undefined ? { temperature: options.temperature } : {}),
    ...(options.maxTokens !== undefined ? { max_tokens: options.maxTokens } : {}),
  };
}

function buildHeaders(provider: ResolvedProvider): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (provider.apiKey) headers.Authorization = `Bearer ${provider.apiKey}`;
  return headers;
}

async function postChat(options: ChatOptions, stream: boolean): Promise<Response> {
  const { provider } = options;
  const url = `${provider.baseUrl.replace(/\/+$/, '')}/chat/completions`;
  const res = await fetch(url, {
    method: 'POST',
    headers: buildHeaders(provider),
    body: JSON.stringify(buildBody(options, stream)),
    signal: options.signal,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new AppError(
      `${provider.label} 返回 ${res.status}: ${text.slice(0, 500)}`,
      502,
      'AI_UPSTREAM_ERROR',
    );
  }
  return res;
}

export async function chatCompletion(options: ChatOptions): Promise<ChatResult> {
  const res = await postChat(options, false);
  const data: any = await res.json();
  const choice = data?.choices?.[0];
  const content = choice?.message?.content ?? '';

  return {
    provider: options.provider.id,
    model: data?.model ?? options.provider.model,
    content: typeof content === 'string' ? content : '',
    finishReason: choice?.finish_reason ?? null,
    usage: data?.usage,
  };
}

/** 拉取该供应商实际可用的模型列表（OpenAI 兼容的 GET /models） */
export async function listModels(provider: ResolvedProvider): Promise<string[]> {
  const url = `${provider.baseUrl.replace(/\/+$/, '')}/models`;
  const res = await fetch(url, { headers: buildHeaders(provider) });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new AppError(
      `${provider.label} 返回 ${res.status}: ${text.slice(0, 300)}`,
      502,
      'AI_UPSTREAM_ERROR',
    );
  }

  const data: any = await res.json();
  const items: any[] = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];

  const ids: string[] = [];
  for (const item of items) {
    const id = typeof item === 'string' ? item : item?.id;
    if (typeof id === 'string' && id.length > 0) ids.push(id);
  }

  return Array.from(new Set(ids)).sort();
}

/** 按 SSE 逐段产出 delta 文本 */
export async function* streamChatCompletion(
  options: ChatOptions,
): AsyncGenerator<string, void, unknown> {
  const res = await postChat(options, true);
  const reader = res.body?.getReader();
  if (!reader) {
    throw new AppError('上游未返回流式响应体', 502, 'AI_UPSTREAM_ERROR');
  }

  const decoder = new TextDecoder();
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (payload === '[DONE]') return;

      let parsed: any;
      try {
        parsed = JSON.parse(payload);
      } catch {
        continue;
      }
      const delta = parsed?.choices?.[0]?.delta?.content;
      if (typeof delta === 'string' && delta.length > 0) yield delta;
    }
  }
}
