import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { getProjectRepository } from '../repositories';
import { AppError } from '../middleware/errorHandler';

const router = Router();

const typeEnum = z.enum(['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9']);

const slideSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().max(500),
  bullets: z.array(z.string().max(1000)).max(100),
  contentType: typeEnum,
  alternatives: z.array(typeEnum).max(9),
  confidence: z.number().min(0).max(1),
  evidence: z.string().max(1000),
  density: z.enum(['sparse', 'moderate', 'dense']),
  layout: z.enum(['center', 'list', 'two-col', 'visual', 'cards', 'numbered', 'sidebar', 'stat-left', 'timeline-v', 'statement']).nullable(),
  edited: z.boolean(),
});

const inputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  outlineText: z.string().max(200000),
  slides: z.array(slideSchema).max(300),
  themeId: z.string().min(1).max(64),
  aspect: z.enum(['16:9', '4:3']),
  status: z.enum(['draft', 'generated', 'exported']),
  sources: z
    .array(z.object({ title: z.string().max(300), url: z.string().max(2000) }))
    .max(40)
    .optional(),
});

router.get('/', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await (await getProjectRepository()).list();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = inputSchema.parse(req.body);
    const data = await (await getProjectRepository()).create(input);
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await (await getProjectRepository()).get(String(req.params.id));
    if (!data) throw new AppError('Project not found', 404, 'NOT_FOUND');
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = inputSchema.parse(req.body);
    const data = await (await getProjectRepository()).update(String(req.params.id), input);
    if (!data) throw new AppError('Project not found', 404, 'NOT_FOUND');
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/exported', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await (await getProjectRepository()).markExported(String(req.params.id));
    if (!data) throw new AppError('Project not found', 404, 'NOT_FOUND');
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const removed = await (await getProjectRepository()).remove(String(req.params.id));
    if (!removed) throw new AppError('Project not found', 404, 'NOT_FOUND');
    res.json({ success: true, data: { id: String(req.params.id) } });
  } catch (err) {
    next(err);
  }
});

export default router;
