/**
 * 图形几何自检：确认每种已渲染图形的所有矩形都落在正文带内、且不超过声明的 band 高度。
 * 只算几何，不渲染，不需要浏览器或 PowerPoint。
 * 用法：npx tsx scripts/check-graphic-geom.ts
 */
import { GRAPHICS } from '../shared/lib/graphics';
import { bandBox, gridRects, insideBox, pyramidRects, rowRects, type Rect } from '../shared/lib/graphicGeometry';

const W = 13.333;
const H = 7.5;
const padX = W * 0.06;
const body: Rect = { x: padX, y: 1.9, w: W - padX * 2, h: H - 1.9 - 0.9 };

let failures = 0;

function assertInside(label: string, rects: Rect[], band: number) {
  const area = bandBox(body, band);
  const bandHeight = body.h * band;
  for (const rect of rects) {
    if (!insideBox(rect, area)) {
      console.log(`FAIL  ${label} 越界`, rect, area);
      failures += 1;
    }
    if (rect.h > bandHeight + 1e-6) {
      console.log(`FAIL  ${label} 高度超出 band`, rect.h.toFixed(3), '>', bandHeight.toFixed(3));
      failures += 1;
    }
  }
}

for (const def of GRAPHICS.filter((graphic) => graphic.rendered)) {
  const gap = body.w * def.gapRatio;
  for (let count = def.slots[0]; count <= def.slots[1]; count++) {
    const area = bandBox(body, def.band);
    const label = `${def.id}(${count}条)`;

    if (def.id === 'columns-3') assertInside(label, gridRects(area, count, 3, gap), def.band);
    else if (def.id === 'cycle-4' || def.id === 'matrix-2x2') assertInside(label, gridRects(area, count, 2, gap), def.band);
    else if (def.id === 'steps-4' || def.id === 'kpi-cards') assertInside(label, rowRects(area, count, gap), def.band);
    else if (def.id === 'pyramid-3') assertInside(label, pyramidRects(area, count, gap), def.band);
    else if (def.id === 'vs-compare') {
      const w = (area.w - 0.9) / 2;
      assertInside(
        label,
        [
          { x: area.x, y: area.y, w, h: area.h },
          { x: area.x + w + 0.9, y: area.y, w, h: area.h },
        ],
        def.band,
      );
    } else if (def.id === 'timeline-h') {
      const step = area.w / count;
      const dots = Array.from({ length: count }, (_, i) => ({
        x: area.x + step * i + step / 2 - 0.12,
        y: area.y + area.h * 0.25 - 0.1,
        w: 0.24,
        h: 0.24,
      }));
      assertInside(label, dots, def.band);
    }
  }
  const bandPct = Math.round(def.band * 100);
  console.log(`OK    ${def.id.padEnd(12)} band=${bandPct}% 占正文高度，槽位 ${def.slots[0]}-${def.slots[1]}`);
}

console.log(failures === 0 ? '\n几何自检全部通过' : `\n几何自检失败 ${failures} 处`);
process.exit(failures === 0 ? 0 : 1);
