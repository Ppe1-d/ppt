import type { AspectRatio, Slide } from '@shared/types/api';
import { computeMetrics } from '@shared/lib/slideRules';
import type { Theme } from '@shared/lib/themes';

const hex = (c: string) => c.replace('#', '').toUpperCase();

function stamp(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}

export async function exportPptx(name: string, slides: Slide[], theme: Theme, aspect: AspectRatio): Promise<string> {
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
      const makeBullets = (items: string[], bullet: boolean) =>
        items.map((b) => ({ text: b, options: { bullet, breakLine: true, paraSpaceAfter: 10 } }));
      const textOpts = { fontFace: theme.fonts.body, fontSize: bodyPt, color: hex(c.text), valign: 'top' as const, fit: 'shrink' as const };
      if (m.layout === 'center') {
        s.addText(makeBullets(slide.bullets, false), { ...textOpts, x: padX + 0.8, y: top, w: bodyW - 1.6, h: bodyH, align: 'center', valign: 'middle' });
      } else if (m.layout === 'list') {
        s.addText(makeBullets(slide.bullets, true), { ...textOpts, x: padX, y: top, w: bodyW, h: bodyH });
      } else if (m.layout === 'two-col') {
        const half = Math.ceil(slide.bullets.length / 2);
        const colW = (bodyW - 0.4) / 2;
        s.addText(makeBullets(slide.bullets.slice(0, half), true), { ...textOpts, x: padX, y: top, w: colW, h: bodyH });
        s.addText(makeBullets(slide.bullets.slice(half), true), { ...textOpts, x: padX + colW + 0.4, y: top, w: colW, h: bodyH });
      } else {
        const colW = (bodyW - 0.5) / 2;
        s.addText(makeBullets(slide.bullets, true), { ...textOpts, x: padX, y: top, w: colW, h: bodyH });
        const label = ['T3', 'T9'].includes(slide.contentType) ? '图表占位' : slide.contentType === 'T4' ? '流程图占位' : slide.contentType === 'T6' ? '表格占位' : '图片占位';
        s.addShape('roundRect', { x: padX + colW + 0.5, y: top, w: colW, h: bodyH, fill: { color: hex(c.surface) }, line: { color: hex(c.primary), width: 1, dashType: 'dash' }, rectRadius: 0.1 });
        s.addText(label, { x: padX + colW + 0.5, y: top, w: colW, h: bodyH, align: 'center', valign: 'middle', fontFace: theme.fonts.body, fontSize: 18, color: hex(c.textMuted) });
      }
    }
    s.addShape('line', { x: padX, y: H - 0.65, w: bodyW, h: 0, line: { color: hex(c.textMuted), width: 0.5 } });
    s.addText('SmartPPT AI 智能生成', { x: padX, y: H - 0.6, w: 4, h: 0.4, fontFace: theme.fonts.body, fontSize: 11, color: hex(c.textMuted) });
    s.addText(`${idx + 1} / ${slides.length}`, { x: W - padX - 2, y: H - 0.6, w: 2, h: 0.4, align: 'right', fontFace: theme.fonts.body, fontSize: 11, color: hex(c.textMuted) });
  });

  const safeName = (name || '未命名项目').replace(/[\\/:*?"<>|]/g, '_');
  const fileName = `${safeName}_${stamp()}.pptx`;
  await pptx.writeFile({ fileName });
  return fileName;
}
