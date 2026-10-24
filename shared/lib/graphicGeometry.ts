/**
 * 图形几何计算：预览与导出共用同一套矩形推导，避免两边尺寸各算一套。
 * 纯函数，不依赖 DOM 或 pptxgenjs，便于直接测试。
 */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** 把正文区收成一条垂直居中的带状区域，band 为占正文高度比例 */
export function bandBox(box: Rect, band: number): Rect {
  const h = box.h * Math.max(0.05, Math.min(1, band));
  return { x: box.x, y: box.y + (box.h - h) / 2, w: box.w, h };
}

/** 单行等分（步骤、指标卡） */
export function rowRects(box: Rect, count: number, gap: number): Rect[] {
  if (count <= 0) return [];
  const w = (box.w - gap * (count - 1)) / count;
  return Array.from({ length: count }, (_, i) => ({ x: box.x + i * (w + gap), y: box.y, w, h: box.h }));
}

/** 网格等分（三栏、四象限、循环） */
export function gridRects(box: Rect, count: number, cols: number, gap: number): Rect[] {
  if (count <= 0) return [];
  const rows = Math.ceil(count / cols);
  const w = (box.w - gap * (cols - 1)) / cols;
  const h = (box.h - gap * (rows - 1)) / rows;
  return Array.from({ length: count }, (_, i) => ({
    x: box.x + (i % cols) * (w + gap),
    y: box.y + Math.floor(i / cols) * (h + gap),
    w,
    h,
  }));
}

/** 金字塔：宽度自上而下递增，整体居中 */
export function pyramidRects(box: Rect, count: number, gap: number): Rect[] {
  if (count <= 0) return [];
  const h = (box.h - gap * (count - 1)) / count;
  return Array.from({ length: count }, (_, i) => {
    const ratio = 0.55 + (i / Math.max(1, count - 1)) * 0.45;
    const w = box.w * ratio;
    return { x: box.x + (box.w - w) / 2, y: box.y + i * (h + gap), w, h };
  });
}

export function insideBox(rect: Rect, box: Rect, epsilon = 1e-6): boolean {
  return (
    rect.x >= box.x - epsilon &&
    rect.y >= box.y - epsilon &&
    rect.x + rect.w <= box.x + box.w + epsilon &&
    rect.y + rect.h <= box.y + box.h + epsilon
  );
}
