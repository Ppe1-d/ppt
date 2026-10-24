import { AppError } from '../middleware/errorHandler';

/**
 * 联网检索：把搜索结果当作「参考资料」拼进生成 prompt。
 * 各家的免费额度与端点摘自官网（见 docUrl），额度随时可能调整，以官网为准。
 */
export interface SearchProviderDef {
  id: string;
  label: string;
  endpoint: string;
  method: 'GET' | 'POST';
  /** 鉴权方式：header 名 / bearer / 请求体字段 */
  auth: { type: 'header' | 'bearer' | 'body'; name?: string };
  keyEnv: string;
  baseUrlEnv: string;
  /** 免费额度说明，前端直接展示 */
  freeNote: string;
  docUrl: string;
}

export const SEARCH_PROVIDERS: SearchProviderDef[] = [
  {
    id: 'tavily',
    label: 'Tavily',
    endpoint: 'https://api.tavily.com/search',
    method: 'POST',
    auth: { type: 'body', name: 'api_key' },
    keyEnv: 'TAVILY_API_KEY',
    baseUrlEnv: 'TAVILY_BASE_URL',
    freeNote: '免费 1000 credits/月，无需信用卡；另有无 Key 的 keyless 模式（本服务暂未接入）',
    docUrl: 'https://docs.tavily.com/documentation/api-credits',
  },
  {
    id: 'serper',
    label: 'Serper（Google 结果）',
    endpoint: 'https://google.serper.dev/search',
    method: 'POST',
    auth: { type: 'header', name: 'X-API-KEY' },
    keyEnv: 'SERPER_API_KEY',
    baseUrlEnv: 'SERPER_BASE_URL',
    freeNote: '注册送 2500 次一次性免费额度，无需信用卡；之后约 $1/1000 次，大包可低至 $0.3/1000 次',
    docUrl: 'https://serper.dev',
  },
  {
    id: 'brave',
    label: 'Brave Search',
    endpoint: 'https://api.search.brave.com/res/v1/web/search',
    method: 'GET',
    auth: { type: 'header', name: 'X-Subscription-Token' },
    keyEnv: 'BRAVE_API_KEY',
    baseUrlEnv: 'BRAVE_BASE_URL',
    freeNote: '每月最多 $20 免费调用额度，超出走预付额度',
    docUrl: 'https://brave.com/search/api/',
  },
  {
    id: 'bocha',
    label: '博查 Bocha（中文强）',
    endpoint: 'https://api.bochaai.com/v1/web-search',
    method: 'POST',
    auth: { type: 'bearer' },
    keyEnv: 'BOCHA_API_KEY',
    baseUrlEnv: 'BOCHA_BASE_URL',
    freeNote: '中文结果覆盖好，按调用计费；免费额度以官网公示为准',
    docUrl: 'https://bocha-ai.feishu.cn/wiki/RWdvw557Li3IJekGeLkcDFa3n1f',
  },
];

export interface SearchHit {
  title: string;
  url: string;
  snippet: string;
}

export interface SearchOptions {
  providerId?: string;
  apiKey?: string;
  query: string;
  count?: number;
}

function resolveProvider(providerId?: string): SearchProviderDef {
  const id = providerId?.trim() || process.env.SEARCH_PROVIDER?.trim() || SEARCH_PROVIDERS[0].id;
  const def = SEARCH_PROVIDERS.find((item) => item.id === id);
  if (!def) {
    throw new AppError(
      `未知的搜索提供商 "${id}"，可选：${SEARCH_PROVIDERS.map((item) => item.id).join('、')}`,
      400,
      'UNKNOWN_SEARCH_PROVIDER',
    );
  }
  return def;
}

function baseUrl(def: SearchProviderDef): string {
  return process.env[def.baseUrlEnv]?.trim() || def.endpoint;
}

function pickArray(data: any): any[] {
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.organic)) return data.organic;
  if (Array.isArray(data?.web?.results)) return data.web.results;
  if (Array.isArray(data?.data?.webPages?.value)) return data.data.webPages.value;
  if (Array.isArray(data?.data)) return data.data;
  return [];
}

function normalize(items: any[]): SearchHit[] {
  return items
    .map((item) => ({
      title: String(item?.title ?? item?.name ?? ''),
      url: String(item?.url ?? item?.link ?? ''),
      snippet: String(item?.content ?? item?.snippet ?? item?.description ?? ''),
    }))
    .filter((hit) => hit.url.length > 0 && (hit.title.length > 0 || hit.snippet.length > 0));
}

export async function searchWeb(options: SearchOptions): Promise<{ provider: string; hits: SearchHit[] }> {
  const def = resolveProvider(options.providerId);
  const apiKey = options.apiKey?.trim() || process.env[def.keyEnv]?.trim();
  if (!apiKey) {
    throw new AppError(
      `搜索提供商 ${def.label} 缺少密钥：请在请求中传 apiKey，或设置环境变量 ${def.keyEnv}`,
      400,
      'MISSING_SEARCH_KEY',
    );
  }

  const count = Math.max(1, Math.min(options.count ?? 5, 10));
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (def.auth.type === 'header' && def.auth.name) headers[def.auth.name] = apiKey;
  if (def.auth.type === 'bearer') headers.Authorization = `Bearer ${apiKey}`;

  const url = new URL(baseUrl(def));
  if (def.method === 'GET') {
    url.searchParams.set('q', options.query);
    url.searchParams.set('count', String(count));
  }

  const body =
    def.method === 'POST'
      ? JSON.stringify(
          def.id === 'tavily'
            ? { api_key: apiKey, query: options.query, max_results: count, search_depth: 'basic' }
            : def.id === 'serper'
              ? { q: options.query, num: count }
              : { query: options.query, count, summary: false },
        )
      : undefined;

  const res = await fetch(url.toString(), { method: def.method, headers, body });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new AppError(`${def.label} 检索失败 ${res.status}：${text.slice(0, 300)}`, 502, 'SEARCH_UPSTREAM_ERROR');
  }

  const data: any = await res.json();
  return { provider: def.id, hits: normalize(pickArray(data)).slice(0, count) };
}

/** 从搜索结果拼成一段参考资料文本，带来源链接 */
export function hitsToReferences(topic: string, hits: SearchHit[]): string {
  if (hits.length === 0) return '';
  const lines = hits.map((hit, i) => `${i + 1}. ${hit.title}｜${hit.snippet}（来源：${hit.url}）`);
  return `关于「${topic}」的检索结果：\n${lines.join('\n')}`;
}
