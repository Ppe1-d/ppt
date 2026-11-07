import { z } from 'zod';

const typeEnum = z.enum(['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9']);

export const slideSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().max(500),
  bullets: z.array(z.string().max(1000)).max(100),
  contentType: typeEnum,
  alternatives: z.array(typeEnum).max(9),
  confidence: z.number().min(0).max(1),
  evidence: z.string().max(1000),
  density: z.enum(['sparse', 'moderate', 'dense']),
  layout: z.enum(['center', 'list', 'two-col', 'visual', 'cards', 'numbered', 'sidebar', 'stat-left', 'timeline-v', 'statement']).nullable(),
  graphic: z.string().max(32).nullish(),
  emphasis: z.array(z.enum(['key', 'normal', 'muted'])).max(100).optional(),
  edited: z.boolean(),
  contentEdited: z.boolean().optional(),
});
