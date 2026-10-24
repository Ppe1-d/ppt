import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AppError } from '../middleware/errorHandler';
import { requireAdmin, requireAuth } from '../middleware/auth';
import { addThemeTemplate, listThemeTemplates, removeThemeTemplate, setThemeEnabled, THEME_SCENES } from '../templates/themes';

const router = Router();

const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/, '颜色必须是 #RRGGBB');

const themeSchema = z.object({
  id: z.string().min(2).max(40).regex(/^[a-z0-9-]+$/, 'id 只能用小写字母、数字和连字符'),
  name: z.string().min(1).max(40),
  scene: z.enum(THEME_SCENES as [string, ...string[]]),
  reason: z.string().max(120).default(''),
  keywords: z.array(z.string().max(20)).max(20).default([]),
  dataFriendly: z.boolean().default(false),
  colors: z.object({
    primary: hex,
    secondary: hex,
    accent: hex,
    background: hex,
    surface: hex,
    text: hex,
    textMuted: hex,
  }),
  fonts: z.object({
    title: z.string().min(1).max(60),
    body: z.string().min(1).max(60),
    stack: z.string().min(1).max(300),
    titleStack: z.string().max(300).optional(),
  }),
});

router.get('/', requireAuth, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isAdmin = req.user?.role === 'admin';
    const records = await listThemeTemplates(!isAdmin);
    res.json({
      success: true,
      data: records.map((record) => ({
        theme: record.theme,
        enabled: record.enabled,
        createdAt: record.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const theme = themeSchema.parse(req.body);
    let record;
    try {
      record = await addThemeTemplate(theme as never, req.user!.id);
    } catch (err) {
      if (err instanceof Error && err.message === 'THEME_ID_TAKEN') {
        throw new AppError('该主题 id 已存在', 409, 'THEME_ID_TAKEN');
      }
      throw err;
    }
    res.status(201).json({ success: true, data: record });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body);
    const record = await setThemeEnabled(String(req.params.id), enabled);
    if (!record) throw new AppError('模板不存在', 404, 'NOT_FOUND');
    res.json({ success: true, data: record });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAdmin, async (req: Request, res: Response, next: NextFunction) => {
  try {
    const removed = await removeThemeTemplate(String(req.params.id));
    if (!removed) throw new AppError('模板不存在', 404, 'NOT_FOUND');
    res.json({ success: true, data: { id: String(req.params.id) } });
  } catch (err) {
    next(err);
  }
});

export default router;
