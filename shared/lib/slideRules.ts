import type { AspectRatio, ContentTypeCode, Density, LayoutId, Slide } from '../types/api';

export const TYPE_META: Record<ContentTypeCode, { name: string; short: string }> = {
  T1: { name: '封面 / 章节页', short: '章节' },
  T2: { name: '要点列表', short: '列表' },
  T3: { name: '数据对比', short: '数据' },
  T4: { name: '流程 / 时间线', short: '流程' },
  T5: { name: '图文并茂', short: '图文' },
  T6: { name: '表格', short: '表格' },
  T7: { name: '引用 / 金句', short: '金句' },
  T8: { name: '总结 / 行动项', short: '总结' },
  T9: { name: '图表趋势', short: '图表' },
};

export const LAYOUT_META: Record<LayoutId, { name: string }> = {
  center: { name: '居中大字' },
  list: { name: '单栏列表' },
  'two-col': { name: '双栏' },
  visual: { name: '图文并排' },
};

export const LAYOUT_IDS: LayoutId[] = ['center', 'list', 'two-col', 'visual'];

export function newId(prefix = 's'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function computeDensity(title: string, bullets: string[]): Density {
  if (bullets.length === 0) return 'sparse';
  const total = bullets.reduce((sum, b) => sum + b.length, 0);
  const longest = bullets.reduce((max, b) => Math.max(max, b.length), 0);
  const hasData = /\d/.test(bullets.join('')) ? 6 : 0;
  const score = bullets.length * 10 + total / 10 + longest / 8 + hasData + title.length / 20;
  if (score < 42) return 'sparse';
  if (score < 78) return 'moderate';
  return 'dense';
}

export function resolveLayout(slide: Pick<Slide, 'contentType' | 'density' | 'layout' | 'bullets'>): LayoutId {
  if (slide.layout) return slide.layout;
  if (slide.contentType === 'T1' || slide.contentType === 'T7') return 'center';
  if (slide.density === 'dense') return 'two-col';
  if (['T3', 'T4', 'T5', 'T6', 'T9'].includes(slide.contentType)) return 'visual';
  if (slide.density === 'sparse') return 'center';
  return 'list';
}

const BASE_FONT: Record<Density, number> = { sparse: 2.7, moderate: 2.2, dense: 1.9 };
const SCALE_STEPS = [1, 0.95, 0.9, 0.85, 0.8];
export const MIN_FONT_CQW = 1.7;

export interface LayoutMetrics {
  layout: LayoutId;
  fontCqw: number;
  scale: number;
  overflow: boolean;
  fill: number;
}

/** Overflow budget: step the body font down 100% → 80%, never below the 16pt floor. */
export function computeMetrics(slide: Slide, aspect: AspectRatio): LayoutMetrics {
  const layout = resolveLayout(slide);
  const avail = aspect === '16:9' ? 33 : 44;
  const colW = layout === 'center' ? 66 : layout === 'list' ? 78 : 40;
  const columnItems = layout === 'two-col' ? slide.bullets.slice(0, Math.ceil(slide.bullets.length / 2)) : slide.bullets;
  const base = BASE_FONT[slide.density];
  const measure = (fs: number) => {
    const perLine = Math.max(4, colW / fs);
    const lines = columnItems.reduce((sum, b) => sum + Math.max(1, Math.ceil(b.length / perLine)), 0);
    return lines * fs * 1.5 + columnItems.length * fs * 0.7;
  };
  let chosen = Math.max(MIN_FONT_CQW, base * SCALE_STEPS[SCALE_STEPS.length - 1]);
  let scale = SCALE_STEPS[SCALE_STEPS.length - 1];
  let overflow = true;
  for (const s of SCALE_STEPS) {
    const fs = Math.max(MIN_FONT_CQW, base * s);
    if (measure(fs) <= avail) {
      chosen = fs;
      scale = s;
      overflow = false;
      break;
    }
  }
  if (slide.bullets.length === 0) overflow = false;
  const fill = slide.bullets.length === 0 ? 0.3 : Math.min(1, measure(chosen) / avail);
  return { layout, fontCqw: chosen, scale, overflow, fill };
}
