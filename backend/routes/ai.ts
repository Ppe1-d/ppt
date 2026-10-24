import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { listProviders, resolveProvider } from '../ai/providers';
import { chatCompletion, streamChatCompletion, type ChatMessage } from '../ai/client';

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
