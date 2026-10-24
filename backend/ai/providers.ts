import { AppError } from '../middleware/errorHandler';

/**
 * 供应商注册表。
 * 所有平台都按 OpenAI Chat Completions 协议调用，差异只在 baseURL、密钥环境变量和模型名。
 */
export interface ProviderDefinition {
  id: string;
  label: string;
  baseUrl: string;
  /** 未设置表示该平台不需要密钥（如本地 Ollama） */
  apiKeyEnv?: string;
  defaultModel: string;
  models: string[];
  /**
   * 是否具备视觉（看图）能力，决定能否启用第二轮视觉复核。
   * 注意：同一平台不同模型能力不同（例如 qwen-plus 不支持图片、qwen-vl-max 支持），
   * 这里标的是「该平台有可用视觉模型」；实际选中的模型是否支持需使用者自行确认。
   */
  vision: boolean;
  /** 视觉能力的补充说明，会原样出现在 /api/ai/providers 响应里 */
  visionHint?: string;
}

const DEFINITIONS: ProviderDefinition[] = [
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    apiKeyEnv: 'OPENAI_API_KEY',
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
    vision: true,
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    apiKeyEnv: 'DEEPSEEK_API_KEY',
    defaultModel: 'deepseek-chat',
    models: ['deepseek-chat', 'deepseek-reasoner'],
    vision: false,
    visionHint: 'deepseek-chat / reasoner 为纯文本模型，二轮视觉复核会被跳过',
  },
  {
    id: 'moonshot',
    label: 'Moonshot Kimi',
    baseUrl: 'https://api.moonshot.cn/v1',
    apiKeyEnv: 'MOONSHOT_API_KEY',
    defaultModel: 'moonshot-v1-8k',
    models: ['moonshot-v1-8k', 'moonshot-v1-32k', 'moonshot-v1-128k'],
    vision: true,
    visionHint: '需选择该平台的视觉型号（如 kimi 视觉预览版），默认文本模型不支持图片',
  },
  {
    id: 'zhipu',
    label: '智谱 GLM',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    apiKeyEnv: 'ZHIPU_API_KEY',
    defaultModel: 'glm-4-plus',
    models: ['glm-4-plus', 'glm-4-air', 'glm-4-flash'],
    vision: true,
    visionHint: '需选择视觉型号（glm-4v 系列），默认文本模型不支持图片',
  },
  {
    id: 'qwen',
    label: '阿里通义 Qwen',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    apiKeyEnv: 'DASHSCOPE_API_KEY',
    defaultModel: 'qwen-plus',
    models: ['qwen-plus', 'qwen-max', 'qwen-turbo'],
    vision: true,
    visionHint: '需选择 qwen-vl 系列，qwen-plus/turbo 不支持图片',
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    apiKeyEnv: 'GEMINI_API_KEY',
    defaultModel: 'gemini-2.5-flash',
    models: ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-2.5-pro'],
    vision: true,
    visionHint: 'flash / pro 系列本身就支持图片，二轮视觉复核可直接用',
  },
  {
    id: 'ollama',
    label: 'Ollama 本地',
    baseUrl: 'http://127.0.0.1:11434/v1',
    defaultModel: 'qwen2.5:7b',
    models: ['qwen2.5:7b', 'llama3.1:8b'],
    vision: true,
    visionHint: '取决于本地拉取的模型，llava / qwen2-vl 等支持图片',
  },
];

/** OPENAI_API_KEY -> OPENAI，用于派生 *_BASE_URL / *_MODEL 覆盖变量 */
function envPrefix(def: ProviderDefinition): string {
  if (def.apiKeyEnv) return def.apiKeyEnv.replace(/_API_KEY$/, '');
  return def.id.toUpperCase();
}

function resolveApiKey(def: ProviderDefinition): string | undefined {
  if (!def.apiKeyEnv) return undefined;
  const value = process.env[def.apiKeyEnv]?.trim();
  return value || undefined;
}

function resolveBaseUrl(def: ProviderDefinition): string {
  return process.env[`${envPrefix(def)}_BASE_URL`]?.trim() || def.baseUrl;
}

function resolveModel(def: ProviderDefinition, override?: string): string {
  return (
    override?.trim() ||
    process.env[`${envPrefix(def)}_MODEL`]?.trim() ||
    def.defaultModel
  );
}

function isConfigured(def: ProviderDefinition): boolean {
  return resolveApiKey(def) !== undefined || !def.apiKeyEnv;
}

export interface PublicProvider {
  id: string;
  label: string;
  defaultModel: string;
  models: string[];
  configured: boolean;
  vision: boolean;
  visionHint?: string;
}

export interface ResolvedProvider {
  id: string;
  label: string;
  baseUrl: string;
  apiKey?: string;
  model: string;
  vision: boolean;
  visionHint?: string;
}

export function listProviders(): PublicProvider[] {
  return DEFINITIONS.map((def) => ({
    id: def.id,
    label: def.label,
    defaultModel: resolveModel(def),
    models: def.models,
    configured: isConfigured(def),
    vision: def.vision,
    visionHint: def.visionHint,
  }));
}

/**
 * provider 省略时取 AI_DEFAULT_PROVIDER，其次取第一个已配置服务端密钥的供应商。
 * apiKeyOverride 由调用方随请求传入（用户自带密钥），优先于环境变量。
 */
export function resolveProvider(
  providerId?: string,
  model?: string,
  apiKeyOverride?: string,
): ResolvedProvider {
  const serverKeyed = DEFINITIONS.find((def) => def.apiKeyEnv && isConfigured(def))?.id;
  const fallbackId =
    process.env.AI_DEFAULT_PROVIDER?.trim() || serverKeyed || DEFINITIONS[0].id;
  const id = providerId?.trim() || fallbackId;
  const def = DEFINITIONS.find((item) => item.id === id);

  if (!def) {
    throw new AppError(
      `未知的供应商 "${id}"，可选：${DEFINITIONS.map((item) => item.id).join('、')}`,
      400,
      'UNKNOWN_PROVIDER',
    );
  }

  const apiKey = apiKeyOverride?.trim() || resolveApiKey(def);
  if (def.apiKeyEnv && !apiKey) {
    throw new AppError(
      `供应商 ${def.label} 缺少密钥：请在请求中传 apiKey，或设置环境变量 ${def.apiKeyEnv}`,
      400,
      'MISSING_API_KEY',
    );
  }

  return {
    id: def.id,
    label: def.label,
    baseUrl: resolveBaseUrl(def),
    apiKey,
    model: resolveModel(def, model),
    vision: def.vision,
    visionHint: def.visionHint,
  };
}
