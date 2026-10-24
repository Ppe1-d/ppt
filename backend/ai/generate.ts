import { z } from 'zod';
import { AppError } from '../middleware/errorHandler';
import { computeDensity, newId, resolveLayout } from '../../shared/lib/slideRules';
import { findGraphic, fitsGraphicSlots } from '../../shared/lib/graphics';
import type { ContentTypeCode, Slide } from '../../shared/types/api';
import { chatCompletion, streamChatCompletion } from './client';
import { createObjectStreamExtractor } from './jsonStream';
import { buildSlidePrompt } from './prompt';
import { resolveStyle, type SlideStyle } from '../../shared/lib/styles';
import type { ResolvedProvider } from './providers';

const TYPE_CODES = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9'] as const;

const aiSlideSchema = z.object({
  title: z.string().min(1).max(120),
  bullets: z.array(z.string().min(1).max(300)).min(1).max(8),
  contentType: z.enum(TYPE_CODES).optional(),
  layout: z.enum(['center', 'list', 'two-col', 'visual']).nullish(),
  graphic: z.string().max(32).nullish(),
});

const aiPayloadSchema = z.union([
  z.array(aiSlideSchema),
  z.object({ slides: z.array(aiSlideSchema) }),
]);

const FLOW_WORDS = ['首先', '然后', '其次', '最后', '步骤', '阶段', '第一', '第二', '第三', '流程', '时间线', '→'];
const ACTION_WORDS = ['下一步', '计划', '建议', '行动', '安排', '落实', '推进', '待办', '里程碑', '负责人'];
const TREND_WORDS = ['增长', '下降', '提升', '下滑', '上升', '趋势', '同比', '环比', 'CAGR', '涨幅', '跌幅'];

function digitCount(text: string): number {
  return (text.match(/\d+(?:\.\d+)?/g) ?? []).length;
}

/** 类型判据：模型声明的 contentType 是否被内容支撑 */
function fitsType(code: ContentTypeCode, slide: { title: string; bullets: string[] }): boolean {
  const text = slide.title + slide.bullets.join('');
  const numbers = digitCount(text);
  const totalChars = slide.bullets.reduce((sum, bullet) => sum + bullet.length, 0);

  switch (code) {
    case 'T1':
      return slide.bullets.length <= 3;
    case 'T3':
      return numbers >= 2;
    case 'T6':
      return numbers >= 2 || slide.bullets.filter((bullet) => /[｜|\t]/.test(bullet)).length >= 2;
    case 'T9':
      return numbers >= 1 && TREND_WORDS.some((word) => text.includes(word));
    case 'T4':
      return FLOW_WORDS.some((word) => text.includes(word));
    case 'T7':
      return slide.bullets.length <= 2 && totalChars <= 40;
    case 'T8':
      return ACTION_WORDS.some((word) => text.includes(word)) || slide.bullets.length <= 3;
    default:
      return slide.bullets.length >= 1;
  }
}

function coerceType(
  declared: ContentTypeCode,
  slide: { title: string; bullets: string[] },
  index: number,
  warnings: string[],
): ContentTypeCode {
  if (fitsType(declared, slide)) return declared;

  const fallback: ContentTypeCode = fitsType('T2', slide) ? 'T2' : 'T5';
  warnings.push(`第 ${index + 1} 页声明 ${declared}，但内容缺少该类型所需信息，已调整为 ${fallback}`);
  return fallback;
}

function toSlide(
  raw: z.infer<typeof aiSlideSchema>,
  index: number,
  warnings: string[],
): Slide {
  const title = raw.title.trim();
  const bullets = raw.bullets.map((bullet) => bullet.trim()).filter(Boolean);
  const declared = raw.contentType ?? 'T2';
  const contentType = coerceType(declared, { title, bullets }, index, warnings);
  const graphic = resolveGraphic(raw.graphic, bullets.length, index, warnings);

  return {
    id: newId(),
    title,
    bullets,
    contentType,
    alternatives: declared === contentType ? [] : [declared],
    confidence: declared === contentType ? 0.8 : 0.6,
    evidence: 'AI 生成',
    density: computeDensity(title, bullets),
    layout: raw.layout ?? null,
    graphic,
    edited: false,
  };
}

/** 图形必须存在、已实现渲染，且要点数落在槽位区间内，否则丢弃并记一条告警 */
function resolveGraphic(
  requested: string | null | undefined,
  bulletCount: number,
  index: number,
  warnings: string[],
): string | null {
  if (!requested) return null;
  const def = findGraphic(requested);
  if (!def) {
    warnings.push(`第 ${index + 1} 页请求了未知图形 ${requested}，已忽略`);
    return null;
  }
  if (!def.rendered) {
    warnings.push(`第 ${index + 1} 页图形 ${def.label} 尚未实现渲染，已忽略`);
    return null;
  }
  if (!fitsGraphicSlots(def, bulletCount)) {
    const [min, max] = def.slots;
    warnings.push(`第 ${index + 1} 页图形 ${def.label} 需要 ${min}-${max} 条要点，实际 ${bulletCount} 条，已忽略`);
    return null;
  }
  return def.id;
}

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

function collectVarietyWarnings(slides: Slide[]): string[] {
  const warnings: string[] = [];
  if (slides.length < 4) return warnings;

  const typeCounts = new Map<string, number>();
  for (const slide of slides) typeCounts.set(slide.contentType, (typeCounts.get(slide.contentType) ?? 0) + 1);
  const [topType, topCount] = [...typeCounts.entries()].sort((a, b) => b[1] - a[1])[0];
  if (topCount / slides.length > 0.5) {
    warnings.push(`${topCount} 页都是 ${topType}，版面会比较单一；补充带数字或步骤的大纲可改善`);
  }

  const layoutCounts = new Map<string, number>();
  for (const slide of slides) {
    const layout = resolveLayout(slide);
    layoutCounts.set(layout, (layoutCounts.get(layout) ?? 0) + 1);
  }
  const [topLayout, layoutCount] = [...layoutCounts.entries()].sort((a, b) => b[1] - a[1])[0];
  if (layoutCount / slides.length > 0.7) {
    warnings.push(`${layoutCount} 页都用 ${topLayout} 版式，画面重复度高`);
  }

  let run = 1;
  for (let i = 1; i < slides.length; i++) {
    run = slides[i].contentType === slides[i - 1].contentType ? run + 1 : 1;
    if (run >= 3) {
      warnings.push(`第 ${i - 1} 至 ${i + 1} 页连续同类型 ${slides[i].contentType}`);
      break;
    }
  }

  return warnings;
}

export interface GenerateOptions {
  provider: ResolvedProvider;
  outlineText: string;
  styleId?: string;
  maxSlides?: number;
  aspect?: string;
  signal?: AbortSignal;
}

export interface GenerateResult {
  slides: Slide[];
  model: string;
  provider: string;
  style: string;
  warnings: string[];
  durationMs: number;
}

export type GenerateEvent =
  | { type: 'slide'; index: number; slide: Slide }
  | { type: 'warning'; message: string }
  | { type: 'done'; count: number; model: string; style: string; durationMs: number };

function promptFor(options: GenerateOptions, style: SlideStyle) {
  return buildSlidePrompt({
    outlineText: options.outlineText,
    style,
    maxSlides: options.maxSlides,
    aspect: options.aspect,
  });
}

/**
 * 一次性生成：一次模型调用拿完整 JSON 数组。
 */
export async function generateSlides(options: GenerateOptions): Promise<GenerateResult> {
  const style = resolveStyle(options.styleId);
  const startedAt = Date.now();
  const completion = await chatCompletion({
    provider: options.provider,
    messages: promptFor(options, style),
    temperature: 0.4,
    maxTokens: 4096,
    signal: options.signal,
  });
  const durationMs = Date.now() - startedAt;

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

  const warnings: string[] = [];
  const limit = options.maxSlides ?? items.length;
  const slides = items.slice(0, limit).map((item, index) => toSlide(item, index, warnings));
  warnings.push(...collectVarietyWarnings(slides));

  return {
    slides,
    model: completion.model,
    provider: options.provider.id,
    style: style.id,
    warnings,
    durationMs,
  };
}

/**
 * 流式生成：边收边解析，每凑齐一个页面对象就吐一页。
 */
export async function* generateSlidesStream(
  options: GenerateOptions,
): AsyncGenerator<GenerateEvent> {
  const style = resolveStyle(options.styleId);
  const extractor = createObjectStreamExtractor();
  const warnings: string[] = [];
  const collected: Slide[] = [];
  const startedAt = Date.now();
  const limit = options.maxSlides ?? style.pageRange[1];
  const model = options.provider.model;
  let index = 0;

  for await (const delta of streamChatCompletion({
    provider: options.provider,
    messages: promptFor(options, style),
    temperature: 0.4,
    maxTokens: 4096,
    signal: options.signal,
  })) {
    if (index >= limit) break;

    for (const rawJson of extractor.push(delta)) {
      let raw: unknown;
      try {
        raw = JSON.parse(rawJson);
      } catch {
        warnings.push(`跳过一段无法解析的模型输出：${rawJson.slice(0, 80)}`);
        continue;
      }

      const parsedSlide = aiSlideSchema.safeParse(raw);
      if (!parsedSlide.success) {
        warnings.push(`跳过一页结构不完整的内容：${rawJson.slice(0, 80)}`);
        continue;
      }

      const slide = toSlide(parsedSlide.data, index, warnings);
      collected.push(slide);
      yield { type: 'slide', index, slide };
      index++;
      if (index >= limit) break;
    }
  }

  warnings.push(...collectVarietyWarnings(collected));
  for (const message of warnings) {
    yield { type: 'warning', message };
  }

  if (index === 0) {
    throw new AppError('模型没有返回可用页面', 502, 'AI_OUTPUT_INVALID');
  }

  yield { type: 'done', count: index, model, style: style.id, durationMs: Date.now() - startedAt };
}
