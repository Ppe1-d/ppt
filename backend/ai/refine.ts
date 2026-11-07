import { z } from 'zod';
import { AppError } from '../middleware/errorHandler';
import { chatCompletion, type ChatMessage, type ChatContentPart } from './client';
import { findGraphic, fitsGraphicSlots, graphicsForPrompt } from '../../shared/lib/graphics';
import { fitsType } from '../../shared/lib/typeFit';
import type { ContentTypeCode, Slide } from '../../shared/types/api';
import type { ResolvedProvider } from './providers';

const TYPE_CODES = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9'] as const;
const LAYOUTS = ['center', 'list', 'two-col', 'visual', 'cards', 'numbered', 'sidebar', 'stat-left', 'timeline-v', 'statement'] as const;

const patchSchema = z.object({
  index: z.number().int().min(0).max(200),
  reason: z.string().max(300).optional(),
  bullets: z.array(z.string().min(1).max(300)).min(1).max(8).optional(),
  contentType: z.enum(TYPE_CODES).optional(),
  layout: z.enum(LAYOUTS).nullish(),
  graphic: z.string().max(32).nullish(),
  emphasis: z.array(z.enum(['key', 'normal', 'muted'])).max(8).optional(),
});

const payloadSchema = z.union([z.array(patchSchema), z.object({ patches: z.array(patchSchema) })]);

/** 校验后可直接下发给前端的补丁 */
export interface RefinePatch {
  index: number;
  reason?: string;
  bullets?: string[];
  contentType?: ContentTypeCode;
  layout?: (typeof LAYOUTS)[number] | null;
  graphic?: string | null;
  emphasis?: Array<'key' | 'normal' | 'muted'>;
}

export interface RefineInput {
  provider: ResolvedProvider;
  slides: Slide[];
  images: Array<{ index: number; dataUrl: string }>;
  concurrency?: number;
  /** 最多送审多少页，默认 12，避免几十页时把额度打光 */
  maxPages?: number;
  signal?: AbortSignal;
}

export interface RefineResult {
  patches: RefinePatch[];
  warnings: string[];
  model: string;
  durationMs: number;
  reviewed: number;
  /** 因超出页数上限而未送审的页数 */
  skippedPages: number;
}

function extractJson(text: string): unknown {
  const cleaned = text.replace(/```(?:json)?/gi, '').trim();
  const start = cleaned.search(/[[{]/);
  if (start < 0) throw new AppError('视觉复核未返回 JSON', 502, 'AI_OUTPUT_INVALID');
  const end = Math.max(cleaned.lastIndexOf(']'), cleaned.lastIndexOf('}'));
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    throw new AppError('视觉复核返回的 JSON 无法解析', 502, 'AI_OUTPUT_INVALID');
  }
}

function buildMessages(slide: Slide, index: number, total: number, dataUrl: string): ChatMessage[] {
  const system = `你是演示文稿版式审校员。输入是某一页的当前内容与它的渲染截图，请找出真正需要修的问题：
文字被图形压住或被截断、要点过多导致拥挤、版式与内容不匹配、图形与要点数量不匹配、标题与要点重复。

只输出一个 JSON 数组，没有问题就输出 []。元素格式：
{"index": ${index}, "reason": "为什么改", "bullets": ["改后要点"], "layout": "two-col", "graphic": null}

规则：
- 只写需要改的字段，没改的字段不要出现
- emphasis 与 bullets 等长，取值 key / normal / muted，用来拉开字号层级
- 不要修改事实、数字、专有名词，不要为了"更好看"而重写全部内容
- bullets 最多 8 条，每条不超过 40 字
- contentType 只能是 ${TYPE_CODES.join('/')}，layout 只能是 ${LAYOUTS.join('/')}
- graphic 可以为 null（表示去掉图形），或取这些已实现的图形：${graphicsForPrompt()}
- graphic 对应的要点数必须落在槽位区间内
- 没有把握就输出 []`;

  const content: ChatContentPart[] = [
    {
      type: 'text',
      text: `第 ${index + 1}/${total} 页，当前内容：\n${JSON.stringify(
        { title: slide.title, bullets: slide.bullets, contentType: slide.contentType, layout: slide.layout, graphic: slide.graphic ?? null },
        null,
        0,
      )}`,
    },
    { type: 'image_url', image_url: { url: dataUrl } },
  ];

  return [
    { role: 'system', content: system },
    { role: 'user', content },
  ];
}

/** 逐字段校验补丁，非法字段丢弃并记录原因，合法字段保留 */
function sanitizePatch(raw: z.infer<typeof patchSchema>, slides: Slide[]): { patch?: RefinePatch; warning?: string } {
  const slide = slides[raw.index];
  if (!slide) return { warning: `补丁指向不存在的第 ${raw.index + 1} 页，已忽略` };

  const patch: RefinePatch = { index: raw.index, reason: raw.reason };
  const notes: string[] = [];

  if (raw.bullets) {
    const bullets = raw.bullets.map((bullet) => bullet.trim()).filter(Boolean).slice(0, 8);
    if (bullets.length > 0 && !(slide.contentEdited ?? slide.edited)) patch.bullets = bullets;
    else notes.push('要点为空');
  }

  const effectiveBullets = patch.bullets ?? slide.bullets;

  if (raw.contentType) {
    if (fitsType(raw.contentType, { title: slide.title, bullets: effectiveBullets })) {
      patch.contentType = raw.contentType;
    } else {
      notes.push(`类型 ${raw.contentType} 缺乏内容支撑`);
    }
  }

  if (raw.emphasis) {
    patch.emphasis = raw.emphasis.slice(0, effectiveBullets.length);
  }

  if (raw.layout !== undefined) {
    patch.layout = raw.layout ?? null;
  }

  if (raw.graphic !== undefined) {
    if (raw.graphic === null) {
      patch.graphic = null;
    } else {
      const def = findGraphic(raw.graphic);
      if (!def) notes.push(`未知图形 ${raw.graphic}`);
      else if (!def.rendered) notes.push(`图形 ${def.label} 未实现渲染`);
      else if (!fitsGraphicSlots(def, effectiveBullets.length)) {
        const [min, max] = def.slots;
        notes.push(`图形 ${def.label} 需要 ${min}-${max} 条要点，实际 ${effectiveBullets.length} 条`);
      } else patch.graphic = def.id;
    }
  }

  const hasChange =
    patch.bullets || patch.contentType || patch.layout !== undefined || patch.graphic !== undefined || patch.emphasis;
  if (!hasChange) return { warning: `第 ${raw.index + 1} 页补丁没有有效改动${notes.length ? `（${notes.join('；')}）` : ''}` };
  return { patch, warning: notes.length ? `第 ${raw.index + 1} 页部分字段被丢弃：${notes.join('；')}` : undefined };
}

async function reviewOne(input: RefineInput, image: { index: number; dataUrl: string }, warnings: string[], modelName: { value: string }) {
  const slide = input.slides[image.index];
  if (!slide) {
    warnings.push(`截图序号 ${image.index} 超出页面范围，已跳过`);
    return [] as RefinePatch[];
  }

  const completion = await chatCompletion({
    provider: input.provider,
    messages: buildMessages(slide, image.index, input.slides.length, image.dataUrl),
    temperature: 0.2,
    maxTokens: 900,
    signal: input.signal,
  });
  modelName.value = completion.model;

  const parsed = payloadSchema.safeParse(extractJson(completion.content));
  if (!parsed.success) {
    warnings.push(`第 ${image.index + 1} 页复核输出不合规，已跳过`);
    return [];
  }

  const raw = Array.isArray(parsed.data) ? parsed.data : parsed.data.patches;
  const patches: RefinePatch[] = [];
  for (const item of raw) {
    const { patch, warning } = sanitizePatch(item, input.slides);
    if (warning) warnings.push(warning);
    if (patch) patches.push(patch);
  }
  return patches;
}

/**
 * 视觉复核：把每页截图发给视觉模型，返回经过校验的补丁。
 * 调用方需先确认 provider.vision 为 true。
 */
export async function refineSlides(input: RefineInput): Promise<RefineResult> {
  if (input.images.length === 0) {
    throw new AppError('没有可复核的页面截图', 400, 'NO_IMAGES');
  }

  const maxPages = Math.max(1, Math.min(input.maxPages ?? 12, 60));
  const images = input.images.slice(0, maxPages);
  const skippedPages = input.images.length - images.length;

  const startedAt = Date.now();
  const warnings: string[] = [];
  const modelName = { value: input.provider.model };
  const patches: RefinePatch[] = [];
  const concurrency = Math.max(1, Math.min(input.concurrency ?? 2, 4));

  let cursor = 0;
  const worker = async () => {
    for (;;) {
      const current = cursor++;
      if (current >= images.length) return;
      const result = await reviewOne(input, images[current], warnings, modelName);
      patches.push(...result);
    }
  };

  await Promise.all(Array.from({ length: concurrency }, worker));

  return {
    patches: patches.sort((a, b) => a.index - b.index),
    warnings,
    model: modelName.value,
    durationMs: Date.now() - startedAt,
    reviewed: images.length,
    skippedPages,
  };
}
