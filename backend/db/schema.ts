import { pgTable, text, jsonb, integer, timestamp } from 'drizzle-orm/pg-core';
import type { Slide } from '../../shared/types/api';

export const projects = pgTable('projects', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().default(''),
  name: text('name').notNull(),
  outlineText: text('outline_text').notNull().default(''),
  references: text('reference_text').notNull().default(''),
  slides: jsonb('slides').$type<Slide[]>().notNull().default([]),
  themeId: text('theme_id').notNull().default('business-flow'),
  aspect: text('aspect').notNull().default('16:9'),
  status: text('status').notNull().default('draft'),
  exportCount: integer('export_count').notNull().default(0),
  sources: jsonb('sources').$type<Array<{ title: string; url: string }>>().notNull().default([]),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export type ProjectRow = typeof projects.$inferSelect;
