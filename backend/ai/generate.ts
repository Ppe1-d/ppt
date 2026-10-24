import { z } from 'zod';
import { AppError } from '../middleware/errorHandler';
import { computeDensity, newId } from '../../shared/lib/slideRules';
import type { Slide } from '../../shared/types/api';
import { chatCompletion } from './client';
import { buildSlidePrompt } from './prompt';
import type { ResolvedProvider } from './providers';

const TYPE_CODES = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9'] as const;

const aiSlideSchema = z.object({
  title: z.string().min(1).max(120),
  bullets: z.array(z.string().min(1).max(300)).min(1).max(8),
  contentType: z.enum(TYPE_CODES).optional(),
  layout: z.enum(['center', 'list', 'two-col', 'visual']).nullish(),
});

const aiPayloadSchema = z.union([
  z.array(aiSlideSchema),
  z.object({ slides: z.array(aiSlideSchema) }),
]);

/** 模型常在 JSON 外套一层 ```json 围栏或说明文字，这里取最外层数组/对象 */
function extractJson(text: string): unknown {
  const cleaned = text.replace(/```(?:json)?/gi, '').trim();
  const start = cleaned.search(/[[{]/);
  if (start < 0) {
    throw new AppError(`模型输出里没有 JSON：${cleaned.slice(0, 200)}`, 502, 'AI_OUTPUT_INVALID');
  }
  const end = Math.max(cleaned.lastIndexOf(']'), cleaned.lastIndexOf('}'));
  const slice = cleaned.slice(start, end + 1);
  try {
    return JSON.parse(slice);
  } catch {
    throw new AppError(`模型输出的 JSON 无法解析：${slice.slice(0, 200)}`, 502, 'AI_OUTPUT_INVALID');
  }
}

export interface GenerateOptions {
  provider: ResolvedProvider;
  outlineText: string;
  maxSlides?: number;
}

export interface GenerateResult {
  slides: Slide[];
  model: string;
  provider: string;
}

/**
 * 让模型按大纲产出页面内容，再把模型没给的字段（id、density、confidence 等）补全成 Slide。
 */
export async function generateSlides(options: GenerateOptions): Promise<GenerateResult> {
  const { provider } = options;
  const completion = await chatCompletion({
    provider,
    messages: buildSlidePrompt(options.outlineText),
    temperature: 0.3,
    maxTokens: 4096,
  });

  const parsed = aiPayloadSchema.safeParse(extractJson(completion.content));
  if (!parsed.success) {
    const detail = parsed.error.issues
      .slice(0, 3)
      .map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('; ');
    throw new AppError(`模型输出不符合页面结构：${detail}`, 502, 'AI_OUTPUT_INVALID');
  }

  const items = Array.isArray(parsed.data) ? parsed.data : parsed.data.slides;
  if (items.length === 0) {
    throw new AppError('模型没有返回任何页面', 502, 'AI_OUTPUT_INVALID');
  }

  const slides: Slide[] = items.slice(0, options.maxSlides ?? 40).map((item) => {
    const title = item.title.trim();
    const bullets = item.bullets.map((bullet) => bullet.trim()).filter(Boolean);
    return {
      id: newId(),
      title,
      bullets,
      contentType: item.contentType ?? 'T2',
      alternatives: [],
      confidence: 0.8,
      evidence: 'AI 生成',
      density: computeDensity(title, bullets),
      layout: item.layout ?? null,
      edited: false,
    };
  });

  return { slides, model: completion.model, provider: provider.id };
}
