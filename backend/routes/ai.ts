import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AppError } from '../middleware/errorHandler';
import { listProviders, resolveProvider } from '../ai/providers';
import { chatCompletion, listModels, streamChatCompletion, type ChatMessage } from '../ai/client';
import { generateSlides, generateSlidesStream } from '../ai/generate';
import { refineSlides } from '../ai/refine';
import { searchWeb, hitsToReferences, SEARCH_PROVIDERS } from '../ai/search';
import type { Slide } from '../../shared/types/api';
import { slideSchema } from '../../shared/lib/slideSchema';

const router = Router();

const messageSchema = z.object({
  role: z.enum(['system', 'user', 'assistant']),
  content: z.string().min(1).max(200000),
});

const chatSchema = z.object({
  provider: z.string().max(64).optional(),
  model: z.string().max(128).optional(),
  /** 用户自带的平台密钥；优先级高于服务端环境变量，不落盘、不写日志 */
  apiKey: z.string().max(512).optional(),
  messages: z.array(messageSchema).min(1).max(200),
  temperature: z.number().min(0).max(2).optional(),
  maxTokens: z.number().int().min(1).max(100000).optional(),
  stream: z.boolean().optional(),
});

router.get('/providers', (_req: Request, res: Response) => {
  res.json({ success: true, data: listProviders() });
});

const searchSchema = z.object({
  provider: z.string().max(32).optional(),
  apiKey: z.string().max(512).optional(),
  query: z.string().min(1).max(200),
  count: z.number().int().min(1).max(10).optional(),
});

/** GET /api/ai/search/providers：列出可用搜索源及免费额度说明 */
router.get('/search/providers', (_req: Request, res: Response) => {
  res.json({
    success: true,
    data: SEARCH_PROVIDERS.map((item) => ({
      id: item.id,
      label: item.label,
      freeNote: item.freeNote,
      docUrl: item.docUrl,
    })),
  });
});

/** POST /api/ai/search：单次检索，用于设置里的「测试检索」 */
router.post('/search', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = searchSchema.parse(req.body);
    const headerKey = req.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
    const result = await searchWeb({
      providerId: input.provider,
      apiKey: input.apiKey || headerKey,
      query: input.query,
      count: input.count,
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

const modelsSchema = z.object({
  provider: z.string().max(64).optional(),
  apiKey: z.string().max(512).optional(),
});

/**
 * POST /api/ai/models
 * 拉取该供应商实际可用的模型列表，避免前端写死模型名。
 */
router.post('/models', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = modelsSchema.parse(req.body);
    const headerKey = req.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
    const provider = resolveProvider(input.provider, undefined, input.apiKey || headerKey);
    const models = await listModels(provider);
    res.json({ success: true, data: { provider: provider.id, models } });
  } catch (err) {
    next(err);
  }
});

const generateSchema = z.object({
  outlineText: z.string().min(1).max(100000),
  slides: z.array(slideSchema).min(1).max(60).optional(),
  /** 用户手填的参考资料，拼进 prompt */
  references: z.string().max(6000).optional(),
  /** 生成前联网检索：结果并入参考资料 */
  search: z
    .object({
      provider: z.string().max(32).optional(),
      apiKey: z.string().max(512).optional(),
      maxQueries: z.number().int().min(1).max(5).optional(),
    })
    .optional(),
  provider: z.string().max(64).optional(),
  model: z.string().max(128).optional(),
  apiKey: z.string().max(512).optional(),
  style: z.string().max(32).optional(),
  maxSlides: z.number().int().min(1).max(60).optional(),
  aspect: z.enum(['16:9', '4:3']).optional(),
}).refine((input) => !input.slides || new Set(input.slides.map((slide) => slide.id)).size === input.slides.length, {
  message: '页面 id 不能重复', path: ['slides'],
}).refine((input) => !input.slides || input.maxSlides === undefined || input.slides.length <= input.maxSlides, {
  message: '页数上限不能少于当前页面数', path: ['maxSlides'],
});

function deriveQueries(outlineText: string, max: number): string[] {
  const lines = outlineText
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  const headings = lines
    .filter((line) => /^([一二三四五六七八九十]+[、.．]|\d+[.、．]|#)/.test(line))
    .map((line) => line.replace(/^#+\s*/, '').replace(/^([一二三四五六七八九十]+[、.．]|\d+[.、．])\s*/, '').slice(0, 30));
  const picks = headings.length > 0 ? headings : lines.map((line) => line.slice(0, 30));
  return picks.slice(0, max).filter((query) => query.length > 0);
}

/** 联网检索并把结果拼到参考资料里；任何失败都不阻断生成 */
async function withSearchReferences(
  input: z.infer<typeof generateSchema>,
): Promise<{ references?: string; sources: Array<{ title: string; url: string }> }> {
  const sources: Array<{ title: string; url: string }> = [];
  if (!input.search) return { references: input.references, sources };

  try {
    const searchOutline = input.slides?.map((slide) => `# ${slide.title}`).join('\n') ?? input.outlineText;
    const queries = deriveQueries(searchOutline, input.search.maxQueries ?? 3);
    const blocks: string[] = [];
    for (const query of queries) {
      const { hits } = await searchWeb({
        providerId: input.search.provider,
        apiKey: input.search.apiKey,
        query,
      });
      sources.push(...hits.map((hit) => ({ title: hit.title, url: hit.url })));
      blocks.push(hitsToReferences(query, hits));
    }
    const retrieved = blocks.filter(Boolean).join('\n\n').slice(0, 6000);
    console.log('[ai/search] queries=%d sources=%d', queries.length, sources.length);
    const merged = [input.references?.trim(), retrieved].filter(Boolean).join('\n\n');
    return { references: merged || undefined, sources };
  } catch (err) {
    console.warn('[ai/search] 检索失败，已跳过:', err instanceof Error ? err.message : err);
    return { references: input.references, sources };
  }
}

function readProvider(req: Request, input: z.infer<typeof generateSchema>) {
  const headerKey = req.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
  return resolveProvider(input.provider, input.model, input.apiKey || headerKey);
}

/**
 * POST /api/ai/generate
 * 大纲 -> 页面内容。模型输出不合规或调用失败时返回 5xx，由前端回退本地规则。
 */
router.post('/generate', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = generateSchema.parse(req.body);
    const provider = readProvider(req, input);
    const { references, sources } = await withSearchReferences(input);
    const result = await generateSlides({
      provider,
      outlineText: input.outlineText,
      slides: input.slides as Slide[] | undefined,
      references,
      styleId: input.style,
      maxSlides: input.maxSlides,
      aspect: input.aspect,
    });
    console.log(
      '[ai/generate] provider=%s model=%s style=%s pages=%d ms=%d warnings=%d',
      result.provider,
      result.model,
      result.style,
      result.slides.length,
      result.durationMs,
      result.warnings.length,
    );
    res.json({ success: true, data: { ...result, sources } });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/ai/generate/stream
 * 逐页返回 SSE：每凑齐一页发 {type:"slide"...}，结束时 {type:"done"}，出错发 {type:"error"}。
 */
router.post('/generate/stream', async (req: Request, res: Response, next: NextFunction) => {
  let input: z.infer<typeof generateSchema>;
  let provider;
  try {
    input = generateSchema.parse(req.body);
    provider = readProvider(req, input);
  } catch (err) {
    return next(err);
  }

  const controller = new AbortController();
  res.on('close', () => { if (!res.writableEnded) controller.abort(); });
  const { references, sources } = await withSearchReferences(input);
  if (controller.signal.aborted) return;

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  if (sources.length > 0) {
    res.write(`data: ${JSON.stringify({ type: 'sources', sources })}

`);
  }

  try {
    for await (const event of generateSlidesStream({
      provider,
      outlineText: input.outlineText,
      slides: input.slides as Slide[] | undefined,
      references,
      styleId: input.style,
      maxSlides: input.maxSlides,
      aspect: input.aspect,
      signal: controller.signal,
    })) {
      if (event.type === 'done') {
        console.log(
          '[ai/generate/stream] provider=%s model=%s style=%s pages=%d ms=%d',
          provider.id,
          event.model,
          event.style,
          event.count,
          event.durationMs,
        );
      }
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    }
  } catch (err) {
    if (!controller.signal.aborted) {
      const message = err instanceof Error ? err.message : String(err);
      const code = err instanceof AppError ? err.code : 'AI_GENERATE_FAILED';
      res.write(`data: ${JSON.stringify({ type: 'error', code, message })}\n\n`);
    }
  } finally {
    res.end();
  }
});

/**
 * POST /api/ai/refine
 * 第二轮视觉复核：前端把每页渲染成图片发来，这里转发给视觉模型，返回经过校验的补丁。
 * 供应商没有视觉能力时返回 skipped=true，由前端静默保留初版。
 */
const refineSchema = z.object({
  provider: z.string().max(64).optional(),
  model: z.string().max(128).optional(),
  apiKey: z.string().max(512).optional(),
  slides: z.array(z.record(z.any())).min(1).max(60),
  /** 用户手动声明当前模型支持看图，覆盖注册表里的能力标记 */
  forceVision: z.boolean().optional(),
  /** 最多送审页数，默认 12 */
  maxPages: z.number().int().min(1).max(60).optional(),
  images: z
    .array(
      z.object({
        index: z.number().int().min(0).max(59),
        dataUrl: z.string().startsWith('data:image/').max(4_000_000),
      }),
    )
    .min(1)
    .max(60),
});

router.post('/refine', async (req: Request, res: Response, next: NextFunction) => {
  const controller = new AbortController();
  res.on('close', () => { if (!res.writableEnded) controller.abort(); });
  try {
    const input = refineSchema.parse(req.body);
    const headerKey = req.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
    const provider = resolveProvider(input.provider, input.model, input.apiKey || headerKey);

    if (!provider.vision && !input.forceVision) {
      res.json({
        success: true,
        data: {
          skipped: true,
          reason: provider.visionHint ?? `${provider.label} 没有视觉能力，已跳过视觉复核`,
          patches: [],
          warnings: [],
          reviewed: 0,
        },
      });
      return;
    }

    const result = await refineSlides({
      provider,
      slides: input.slides as unknown as Slide[],
      // z.infer 在当前 zod 版本下把字段推成可选，运行时值已由 schema 保证
      images: input.images as Array<{ index: number; dataUrl: string }>,
      maxPages: input.maxPages,
      signal: controller.signal,
    });

    console.log(
      '[ai/refine] provider=%s model=%s reviewed=%d patches=%d ms=%d',
      provider.id,
      result.model,
      result.reviewed,
      result.patches.length,
      result.durationMs,
    );
    res.json({ success: true, data: { skipped: false, ...result } });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/ai/chat
 * 非流式返回 JSON；stream=true 时以 SSE 逐段返回 { delta }，结束时发 [DONE]。
 */
router.post('/chat', async (req: Request, res: Response, next: NextFunction) => {
  let input: z.infer<typeof chatSchema>;
  try {
    input = chatSchema.parse(req.body);
  } catch (err) {
    return next(err);
  }

  let provider;
  try {
    const headerKey = req.get('authorization')?.replace(/^Bearer\s+/i, '').trim();
    provider = resolveProvider(input.provider, input.model, input.apiKey || headerKey);
  } catch (err) {
    return next(err);
  }

  const messages = input.messages as ChatMessage[];

  if (!input.stream) {
    try {
      const result = await chatCompletion({
        provider,
        messages,
        temperature: input.temperature,
        maxTokens: input.maxTokens,
      });
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const controller = new AbortController();
  // 用 res 的 close 判断客户端断开；req 在 body 读完时就会 close，会把正常请求也中断掉
  res.on('close', () => {
    if (!res.writableEnded) controller.abort();
  });

  try {
    for await (const delta of streamChatCompletion({
      provider,
      messages,
      temperature: input.temperature,
      maxTokens: input.maxTokens,
      signal: controller.signal,
    })) {
      res.write(`data: ${JSON.stringify({ delta })}\n\n`);
    }
    res.write('data: [DONE]\n\n');
  } catch (err) {
    if (!controller.signal.aborted) {
      const message = err instanceof Error ? err.message : String(err);
      res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
    }
  } finally {
    res.end();
  }
});

export default router;
