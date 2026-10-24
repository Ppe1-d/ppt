export interface AiSettings {
  /** 当前选中的供应商 id */
  provider: string;
  /** 每个供应商各自记住的模型；空表示用该平台默认模型 */
  models: Record<string, string>;
  /** 密钥按供应商分开存，只在本浏览器 */
  keys: Record<string, string>;
  /** 内容风格 id，见 STYLE_OPTIONS */
  style: string;
  /** true 存 localStorage，false 只存 sessionStorage（关标签页即失效） */
  remember: boolean;
}

export const STYLE_OPTIONS = [
  { id: 'business', label: '商务汇报', description: '结论先行，数据支撑，适合方案汇报与立项' },
  { id: 'report', label: '工作总结', description: '进展、数据、问题、下一步，适合周报月报与复盘' },
  { id: 'academic', label: '学术汇报', description: '研究问题、方法、结果、结论，适合答辩与组会' },
  { id: 'creative', label: '创意营销', description: '短句、观点、画面感，适合品牌发布与提案' },
  { id: 'minimal', label: '极简留白', description: '少词、多留白，适合高层简报与快速同步' },
  { id: 'keynote', label: '发布会', description: '大字、强对比、一句话观点，适合产品发布与演讲' },
];

export const PROVIDER_FALLBACK = [
  { id: 'deepseek', label: 'DeepSeek', defaultModel: 'deepseek-chat', models: ['deepseek-chat', 'deepseek-reasoner'] },
  { id: 'openai', label: 'OpenAI', defaultModel: 'gpt-4o-mini', models: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'] },
  { id: 'moonshot', label: 'Moonshot Kimi', defaultModel: 'moonshot-v1-8k', models: ['moonshot-v1-8k', 'moonshot-v1-32k', 'moonshot-v1-128k'] },
  { id: 'zhipu', label: '智谱 GLM', defaultModel: 'glm-4-plus', models: ['glm-4-plus', 'glm-4-air', 'glm-4-flash'] },
  { id: 'qwen', label: '阿里通义 Qwen', defaultModel: 'qwen-plus', models: ['qwen-plus', 'qwen-max', 'qwen-turbo'] },
  { id: 'ollama', label: 'Ollama 本地', defaultModel: 'qwen2.5:7b', models: ['qwen2.5:7b', 'llama3.1:8b'] },
];

const STORAGE_KEY = 'ppt.ai.settings';

const DEFAULT_SETTINGS: AiSettings = { provider: 'deepseek', models: {}, keys: {}, style: 'business', remember: false };

function normalize(raw: unknown): AiSettings {
  const parsed = (raw ?? {}) as Partial<AiSettings>;
  return {
    provider: typeof parsed.provider === 'string' && parsed.provider ? parsed.provider : DEFAULT_SETTINGS.provider,
    models: { ...(parsed.models ?? {}) },
    keys: { ...(parsed.keys ?? {}) },
    style: STYLE_OPTIONS.some((option) => option.id === parsed.style)
      ? (parsed.style as string)
      : DEFAULT_SETTINGS.style,
    remember: Boolean(parsed.remember),
  };
}

export function loadAiSettings(): AiSettings {
  for (const store of [window.localStorage, window.sessionStorage]) {
    try {
      const raw = store.getItem(STORAGE_KEY);
      if (raw) return normalize(JSON.parse(raw));
    } catch {
      // 存储被禁用或内容损坏时退回默认值
    }
  }
  return normalize(undefined);
}

export function saveAiSettings(next: AiSettings): void {
  const raw = JSON.stringify(next);
  if (next.remember) {
    window.localStorage.setItem(STORAGE_KEY, raw);
    window.sessionStorage.removeItem(STORAGE_KEY);
  } else {
    window.sessionStorage.setItem(STORAGE_KEY, raw);
    window.localStorage.removeItem(STORAGE_KEY);
  }
}

/** 组装调用 /api/ai/* 所需的凭据参数 */
export function aiCredentials(settings: AiSettings = loadAiSettings()) {
  return {
    provider: settings.provider,
    model: settings.models[settings.provider] || undefined,
    apiKey: settings.keys[settings.provider] || undefined,
    style: settings.style,
  };
}
