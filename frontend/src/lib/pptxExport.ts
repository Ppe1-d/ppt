import type { AspectRatio, Slide } from '@shared/types/api';
import { EMPHASIS_SCALE, computeMetrics, normalizeEmphasis } from '@shared/lib/slideRules';
import { findGraphic, fitsGraphicSlots, type GraphicDef } from '@shared/lib/graphics';
import { bandBox, gridRects, pyramidRects, rowRects } from '@shared/lib/graphicGeometry';
import type { Theme } from '@shared/lib/themes';
import { downloadBlob, injectSlideTransitions, type TransitionKind } from '@/lib/pptxTransitions';

const hex = (c: string) => c.replace('#', '').toUpperCase();

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * 图形导出：用 pptxgenjs 原生形状绘制，保证导出件里的图形仍是矢量、可编辑。
 * 与预览组件 SlideGraphic.tsx 的 8 种图形一一对应。
 */
function drawGraphic(s: any, def: GraphicDef, items: string[], theme: Theme, rawBox: Box): void {
  const c = theme.colors;
  const cardLine = { color: hex(c.primary), width: 1, transparency: 70 };
  const gap = rawBox.w * def.gapRatio;
  // 图形只占正文区的一部分高度并垂直居中，比例来自 shared/lib/graphics.ts，与预览共用
  const box = bandBox(rawBox, def.band);
  const graphicId = def.id;

  const card = (x: number, y: number, w: number, h: number, text: string, index: number) => {
    s.addShape('roundRect', { x, y, w, h, fill: { color: hex(c.surface) }, line: cardLine, rectRadius: 0.06 });
    s.addShape('ellipse', { x: x + 0.16, y: y + 0.16, w: 0.34, h: 0.34, fill: { color: hex(c.primary) } });
    s.addText(String(index + 1), { x: x + 0.16, y: y + 0.16, w: 0.34, h: 0.34, align: 'center', valign: 'middle', fontSize: 10, bold: true, color: hex(c.surface) });
    s.addText(text, { x: x + 0.14, y: y + 0.62, w: w - 0.28, h: h - 0.72, fontFace: theme.fonts.body, fontSize: 12, color: hex(c.text), valign: 'top', fit: 'shrink' });
  };

  switch (graphicId) {
    case 'columns-3':
    case 'cycle-4':
    case 'matrix-2x2': {
      const cols = graphicId === 'columns-3' ? 3 : 2;
      const rects = gridRects(box, items.length, cols, gap);
      rects.forEach((rect, i) => card(rect.x, rect.y, rect.w, rect.h, items[i], i));
      break;
    }
    case 'vs-compare': {
      const w = (box.w - 0.9) / 2;
      card(box.x, box.y, w, box.h, items[0] ?? '', 0);
      s.addText('VS', { x: box.x + w + 0.1, y: box.y + box.h / 2 - 0.25, w: 0.7, h: 0.5, align: 'center', valign: 'middle', fontSize: 16, bold: true, color: hex(c.accent) });
      card(box.x + w + 0.9, box.y, w, box.h, items[1] ?? '', 1);
      break;
    }
    case 'steps-4': {
      const rects = rowRects(box, items.length, gap);
      rects.forEach((rect, i) => {
        s.addShape('chevron', { x: rect.x, y: rect.y, w: rect.w, h: rect.h, fill: { color: hex(i === 0 ? c.primary : c.surface) }, line: { color: hex(c.primary), width: 1.5 } });
        s.addText(`${i + 1}. ${items[i]}`, {
          x: rect.x + Math.min(0.45, rect.w * 0.14),
          y: rect.y + 0.1,
          w: Math.max(0.6, rect.w - Math.min(0.9, rect.w * 0.28)),
          h: rect.h - 0.2,
          fontFace: theme.fonts.body,
          fontSize: 12,
          color: hex(i === 0 ? c.surface : c.text),
          valign: 'middle',
          align: 'left',
          fit: 'shrink',
        });
      });
      break;
    }
    case 'pyramid-3': {
      const rects = pyramidRects(box, items.length, gap);
      rects.forEach((rect, i) => {
        s.addShape('roundRect', { x: rect.x, y: rect.y, w: rect.w, h: rect.h, fill: { color: hex(c.primary), transparency: [20, 45, 70][i] ?? 70 }, rectRadius: 0.06 });
        s.addText(items[i], { x: rect.x, y: rect.y, w: rect.w, h: rect.h, align: 'center', valign: 'middle', fontFace: theme.fonts.body, fontSize: 13, bold: true, color: hex(c.surface) });
      });
      break;
    }
    case 'timeline-h': {
      const lineY = box.y + box.h * 0.35;
      s.addShape('rect', { x: box.x, y: lineY, w: box.w, h: 0.03, fill: { color: hex(c.primary), transparency: 40 } });
      const step = box.w / items.length;
      items.forEach((item, i) => {
        const cx = box.x + step * i + step / 2;
        s.addShape('ellipse', { x: cx - 0.12, y: lineY - 0.1, w: 0.24, h: 0.24, fill: { color: hex(c.primary) } });
        s.addText(item, { x: cx - step / 2, y: lineY + 0.3, w: step, h: box.h * 0.5, fontFace: theme.fonts.body, fontSize: 11, color: hex(c.text), align: 'center', valign: 'top', fit: 'shrink' });
      });
      break;
    }
    case 'kpi-cards': {
      const rects = rowRects(box, items.length, gap);
      rects.forEach((rect, i) => {
        const { x, y, w, h } = rect;
        s.addShape('roundRect', { x, y, w, h, fill: { color: hex(c.surface) }, line: cardLine, rectRadius: 0.06 });
        const match = items[i].match(/^([^\d]*)([\d.,]+[^\d]*)(.*)$/);
        const value = match ? `${match[1]}${match[2]}` : items[i];
        s.addText(value, { x, y: y + h * 0.14, w, h: h * 0.44, align: 'center', valign: 'middle', fontFace: theme.fonts.title, fontSize: 24, bold: true, color: hex(c.primary), fit: 'shrink' });
        s.addText(items[i], { x: x + 0.1, y: y + h * 0.6, w: w - 0.2, h: h * 0.36, align: 'center', valign: 'top', fontFace: theme.fonts.body, fontSize: 10, color: hex(c.textMuted), fit: 'shrink' });
      });
      break;
    }
    default:
      s.addText(items.join('\n'), { x: box.x, y: box.y, w: box.w, h: box.h, fontFace: theme.fonts.body, fontSize: 14, color: hex(c.text) });
  }
}

function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}

export async function exportPptx(
  name: string,
  slides: Slide[],
  theme: Theme,
  aspect: AspectRatio,
  transition: TransitionKind = 'fade',
): Promise<string> {
  const mod = await import('pptxgenjs');
  const PptxGenJS = mod.default;
  const pptx = new PptxGenJS();
  const W = aspect === '16:9' ? 13.333 : 10;
  const H = 7.5;
  pptx.layout = aspect === '16:9' ? 'LAYOUT_WIDE' : 'LAYOUT_4x3';
  pptx.title = name;
  const c = theme.colors;
  const ptPerCqw = (W * 72) / 100;
  const padX = W * 0.06;
  const bodyW = W - padX * 2;

  slides.forEach((slide, idx) => {
    const s = pptx.addSlide();
    s.background = { color: hex(c.background) };
    const m = computeMetrics(slide, aspect);
    const bodyPt = Math.max(16, Math.round(m.fontCqw * ptPerCqw));
    const isCover = slide.contentType === 'T1';
    const titlePt = isCover ? 40 : Math.round(3.4 * ptPerCqw);

    if (isCover) {
      s.addShape('rect', { x: padX, y: H * 0.34, w: 0.9, h: 0.08, fill: { color: hex(c.primary) } });
      s.addText(slide.title, { x: padX, y: H * 0.38, w: bodyW, h: 1.4, fontFace: theme.fonts.title, fontSize: titlePt, bold: true, color: hex(c.secondary), valign: 'top' });
      if (slide.bullets.length) {
        s.addText(slide.bullets.join('\n'), { x: padX, y: H * 0.38 + 1.5, w: bodyW, h: 1.5, fontFace: theme.fonts.body, fontSize: 20, color: hex(c.textMuted), valign: 'top' });
      }
    } else {
      s.addShape('rect', { x: padX, y: 0.6, w: 0.08, h: 0.85, fill: { color: hex(c.primary) } });
      s.addText(slide.title, { x: padX + 0.25, y: 0.55, w: bodyW - 0.25, h: 0.95, fontFace: theme.fonts.title, fontSize: titlePt, bold: true, color: hex(c.secondary), valign: 'middle', fit: 'shrink' });
      const top = 1.9;
      const bodyH = H - top - 0.9;
      const emphasis = normalizeEmphasis(slide);
      const makeBullets = (items: string[], bullet: boolean, offset = 0) =>
        items.map((b, i) => {
          const level = emphasis[offset + i] ?? 'normal';
          return {
            text: b,
            options: {
              bullet,
              breakLine: true,
              paraSpaceAfter: 10,
              fontSize: Math.round(bodyPt * EMPHASIS_SCALE[level]),
              fontFace: level === 'key' ? theme.fonts.title : theme.fonts.body,
              bold: level === 'key',
              color: level === 'muted' ? hex(c.textMuted) : hex(c.text),
            },
          };
        });
      const textOpts = { fontFace: theme.fonts.body, fontSize: bodyPt, color: hex(c.text), valign: 'top' as const, fit: 'shrink' as const };
      const graphic = findGraphic(slide.graphic);
      if (graphic && fitsGraphicSlots(graphic, slide.bullets.length)) {
        drawGraphic(s, graphic, slide.bullets.slice(0, graphic.slots[1]), theme, { x: padX, y: top, w: bodyW, h: bodyH });
      } else if (m.layout === 'center') {
        s.addText(makeBullets(slide.bullets, false), { ...textOpts, x: padX + 0.8, y: top, w: bodyW - 1.6, h: bodyH, align: 'center', valign: 'middle' });
      } else if (m.layout === 'list') {
        s.addText(makeBullets(slide.bullets, true), { ...textOpts, x: padX, y: top, w: bodyW, h: bodyH, valign: m.fill < 0.7 ? 'middle' : 'top' });
      } else if (m.layout === 'two-col') {
        const half = Math.ceil(slide.bullets.length / 2);
        const colW = (bodyW - 0.4) / 2;
        const valign = m.fill < 0.7 ? ('middle' as const) : ('top' as const);
        s.addText(makeBullets(slide.bullets.slice(0, half), true), { ...textOpts, x: padX, y: top, w: colW, h: bodyH, valign });
        s.addText(makeBullets(slide.bullets.slice(half), true, half), { ...textOpts, x: padX + colW + 0.4, y: top, w: colW, h: bodyH, valign });
      } else if (m.layout === 'cards') {
        const count = slide.bullets.length;
        const cols = count <= 2 ? count : 2;
        const rows = Math.ceil(count / cols);
        const gap = 0.25;
        const cardW = (bodyW - gap * (cols - 1)) / cols;
        const cardH = Math.min(1.5, (bodyH - gap * (rows - 1)) / rows);
        const offsetY = top + (bodyH - (cardH * rows + gap * (rows - 1))) / 2;
        slide.bullets.forEach((item, i) => {
          const cx = padX + (i % cols) * (cardW + gap);
          const cy = offsetY + Math.floor(i / cols) * (cardH + gap);
          s.addShape('roundRect', { x: cx, y: cy, w: cardW, h: cardH, fill: { color: hex(c.surface) }, line: { color: hex(c.primary), width: 1, transparency: 70 }, rectRadius: 0.06 });
          s.addShape('ellipse', { x: cx + 0.16, y: cy + cardH / 2 - 0.17, w: 0.34, h: 0.34, fill: { color: hex(c.primary) } });
          s.addText(String(i + 1), { x: cx + 0.16, y: cy + cardH / 2 - 0.17, w: 0.34, h: 0.34, align: 'center', valign: 'middle', fontSize: 10, bold: true, color: hex(c.surface) });
          s.addText(item, { x: cx + 0.6, y: cy + 0.08, w: cardW - 0.75, h: cardH - 0.16, fontFace: theme.fonts.body, fontSize: Math.round(bodyPt * 0.62), color: hex(c.text), valign: 'middle', fit: 'shrink' });
        });
      } else if (m.layout === 'numbered') {
        const rowH = Math.min(1.15, bodyH / Math.max(1, slide.bullets.length));
        const offsetY = top + (bodyH - rowH * slide.bullets.length) / 2;
        slide.bullets.forEach((item, i) => {
          const y = offsetY + i * rowH;
          s.addText(String(i + 1).padStart(2, '0'), { x: padX, y, w: 0.9, h: rowH, fontFace: theme.fonts.title, fontSize: Math.round(bodyPt * 0.9), bold: true, color: hex(c.primary), valign: 'middle', transparency: 35 });
          s.addText(item, { x: padX + 1.0, y, w: bodyW - 1.0, h: rowH, fontFace: theme.fonts.body, fontSize: bodyPt, color: hex(c.text), valign: 'middle', fit: 'shrink' });
        });
      } else if (m.layout === 'sidebar') {
        s.addShape('rect', { x: padX, y: top, w: 0.12, h: bodyH, fill: { color: hex(c.primary) } });
        s.addText(makeBullets(slide.bullets, true), { ...textOpts, x: padX + 0.5, y: top, w: bodyW - 0.5, h: bodyH, valign: 'middle' });
      } else if (m.layout === 'stat-left') {
        const leftW = bodyW * 0.34;
        s.addText(slide.bullets[0] ?? '', { x: padX, y: top, w: leftW, h: bodyH, fontFace: theme.fonts.title, fontSize: Math.round(bodyPt * 2), bold: true, color: hex(c.primary), valign: 'middle', fit: 'shrink' });
        s.addText(makeBullets(slide.bullets.slice(1), true, 1), { ...textOpts, x: padX + leftW + 0.3, y: top, w: bodyW - leftW - 0.3, h: bodyH, valign: 'middle' });
      } else if (m.layout === 'timeline-v') {
        const rowH = Math.min(1.1, bodyH / Math.max(1, slide.bullets.length));
        const startY = top + (bodyH - rowH * slide.bullets.length) / 2;
        s.addShape('rect', { x: padX + 0.08, y: startY, w: 0.03, h: rowH * Math.max(0, slide.bullets.length - 1), fill: { color: hex(c.primary), transparency: 60 } });
        slide.bullets.forEach((item, i) => {
          const y = startY + i * rowH;
          s.addShape('ellipse', { x: padX, y: y + rowH / 2 - 0.09, w: 0.18, h: 0.18, fill: { color: hex(c.primary) } });
          s.addText(item, { x: padX + 0.4, y, w: bodyW - 0.4, h: rowH, fontFace: theme.fonts.body, fontSize: bodyPt, color: hex(c.text), valign: 'middle', fit: 'shrink' });
        });
      } else if (m.layout === 'statement') {
        s.addText(slide.bullets[0] ?? '', { x: padX + 0.6, y: top + bodyH * 0.12, w: bodyW - 1.2, h: bodyH * 0.5, align: 'center', valign: 'middle', fontFace: theme.fonts.title, fontSize: Math.round(bodyPt * 1.7), bold: true, color: hex(c.secondary), fit: 'shrink' });
        const rest = slide.bullets.slice(1);
        if (rest.length > 0) {
          s.addText(rest.map((b) => ({ text: b, options: { breakLine: true, paraSpaceAfter: 6 } })), { fontFace: theme.fonts.body, fontSize: Math.round(bodyPt * 0.85), color: hex(c.textMuted), align: 'center', x: padX + 1.2, y: top + bodyH * 0.64, w: bodyW - 2.4, h: bodyH * 0.3, valign: 'top', fit: 'shrink' });
        }
      } else if (m.layout === 'visual') {
        const colW = (bodyW - 0.5) / 2;
        s.addText(makeBullets(slide.bullets, true), { ...textOpts, x: padX, y: top, w: colW, h: bodyH, valign: m.fill < 0.7 ? 'middle' : 'top' });
        const label = ['T3', 'T9'].includes(slide.contentType) ? '图表占位' : slide.contentType === 'T4' ? '流程图占位' : slide.contentType === 'T6' ? '表格占位' : '图片占位';
        s.addShape('roundRect', { x: padX + colW + 0.5, y: top, w: colW, h: bodyH, fill: { color: hex(c.surface) }, line: { color: hex(c.primary), width: 1, dashType: 'dash' }, rectRadius: 0.1 });
        s.addText(label, { x: padX + colW + 0.5, y: top, w: colW, h: bodyH, align: 'center', valign: 'middle', fontFace: theme.fonts.body, fontSize: 18, color: hex(c.textMuted) });
      } else {
        s.addText(makeBullets(slide.bullets, true), { ...textOpts, x: padX, y: top, w: bodyW, h: bodyH, valign: 'middle' });
      }
    }
    s.addShape('line', { x: padX, y: H - 0.65, w: bodyW, h: 0, line: { color: hex(c.textMuted), width: 0.5 } });
    s.addText('智能PPT设计助手', { x: padX, y: H - 0.6, w: 4, h: 0.4, fontFace: theme.fonts.body, fontSize: 11, color: hex(c.textMuted) });
    s.addText(`${idx + 1} / ${slides.length}`, { x: W - padX - 2, y: H - 0.6, w: 2, h: 0.4, align: 'right', fontFace: theme.fonts.body, fontSize: 11, color: hex(c.textMuted) });
  });

  const safeName = (name || '未命名项目').replace(/[\\/:*?"<>|]/g, '_');
  const fileName = `${safeName}_${stamp()}.pptx`;

  const raw = (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer;
  const { data } = await injectSlideTransitions(raw, transition);
  downloadBlob(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }), fileName);
  return fileName;
}
