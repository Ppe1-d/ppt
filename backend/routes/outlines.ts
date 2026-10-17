import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { parseOutline } from '../../shared/lib/outlineParser';
import { AppError } from '../middleware/errorHandler';

const router = Router();

const parseSchema = z.object({ text: z.string().max(200000) });

router.post('/parse', (req: Request, res: Response, next: NextFunction) => {
  try {
    const { text } = parseSchema.parse(req.body);
    if (!text.trim()) throw new AppError('请先输入大纲内容', 400, 'EMPTY_OUTLINE');
    const data = parseOutline(text);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

export default router;
