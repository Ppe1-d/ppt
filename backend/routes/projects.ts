import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import type { ProjectInput } from '../../shared/types/api';
import { slideSchema } from '../../shared/lib/slideSchema';
import { getProjectRepository } from '../repositories';
import { currentUserId, requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();

router.use(requireAuth);

const inputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  outlineText: z.string().max(200000),
  references: z.string().max(6000).optional(),
  slides: z.array(slideSchema).max(300),
  themeId: z.string().min(1).max(64),
  aspect: z.enum(['16:9', '4:3']),
  status: z.enum(['draft', 'generated', 'exported']),
  sources: z
    .array(z.object({ title: z.string().max(300), url: z.string().max(2000) }))
    .max(40)
    .optional(),
});

router.get('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await (await getProjectRepository()).list(currentUserId(req));
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post('/', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = inputSchema.parse(req.body) as ProjectInput;
    const data = await (await getProjectRepository()).create(currentUserId(req), input);
    res.status(201).json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await (await getProjectRepository()).get(currentUserId(req), String(req.params.id));
    if (!data) throw new AppError('Project not found', 404, 'NOT_FOUND');
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = inputSchema.parse(req.body) as ProjectInput;
    const data = await (await getProjectRepository()).update(currentUserId(req), String(req.params.id), input);
    if (!data) throw new AppError('Project not found', 404, 'NOT_FOUND');
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.post('/:id/exported', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await (await getProjectRepository()).markExported(currentUserId(req), String(req.params.id));
    if (!data) throw new AppError('Project not found', 404, 'NOT_FOUND');
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const removed = await (await getProjectRepository()).remove(currentUserId(req), String(req.params.id));
    if (!removed) throw new AppError('Project not found', 404, 'NOT_FOUND');
    res.json({ success: true, data: { id: String(req.params.id) } });
  } catch (err) {
    next(err);
  }
});

export default router;
