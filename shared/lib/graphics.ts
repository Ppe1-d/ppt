/**
 * 图形库索引。
 * 图形由代码绘制（预览用 HTML/SVG，导出用 pptxgenjs 原生形状），不引入第三方素材：
 * 这样能跟随主题变色、导出保持矢量，也没有版权问题。
 * rendered=false 表示已登记但尚未实现渲染，prompt 不会把这类图形给模型。
 */
export type GraphicCategory = '对比' | '流程' | '循环' | '层级' | '矩阵' | '时间' | '数据';

export interface GraphicDef {
  id: string;
  label: string;
  category: GraphicCategory;
  purpose: string;
  /** 可承载的要点数区间，模型给出的要点数必须落在区间内才会启用 */
  slots: [number, number];
  /**
   * 图形在正文区内占用的高度比例（0-1），垂直居中。
   * 预览与导出共用这个值，避免一边铺满、一边收着，导致导出件和预览长得不一样。
   */
  band: number;
  /** 元素间距，占正文宽度的比例 */
  gapRatio: number;
  rendered: boolean;
  keywords: string[];
}

export const GRAPHICS: GraphicDef[] = [
  { id: 'columns-3', label: '三栏并列', category: '对比', purpose: '三个并列要点、方案或角色', slots: [3, 3], band: 0.5, gapRatio: 0.015, rendered: true, keywords: ['并列', '三栏', '三个', '方案比较'] },
  { id: 'vs-compare', label: '左右对比', category: '对比', purpose: '两种方案或前后状态对照', slots: [2, 2], band: 0.45, gapRatio: 0.03, rendered: true, keywords: ['对比', '优劣', '前后', '左右'] },
  { id: 'steps-4', label: '横向步骤', category: '流程', purpose: '三到四步的流程或阶段推进', slots: [3, 4], band: 0.28, gapRatio: 0.012, rendered: true, keywords: ['步骤', '流程', '阶段', '推进'] },
  { id: 'cycle-4', label: '循环闭环', category: '循环', purpose: '四个环节构成闭环、迭代', slots: [4, 4], band: 0.58, gapRatio: 0.02, rendered: true, keywords: ['循环', '闭环', '迭代', '飞轮'] },
  { id: 'pyramid-3', label: '三层金字塔', category: '层级', purpose: '三层支撑、优先级或递进关系', slots: [3, 3], band: 0.6, gapRatio: 0.015, rendered: true, keywords: ['层级', '金字塔', '递进', '支撑'] },
  { id: 'matrix-2x2', label: '四象限', category: '矩阵', purpose: '两个维度切出四类', slots: [4, 4], band: 0.6, gapRatio: 0.02, rendered: true, keywords: ['矩阵', '象限', '分类', '定位'] },
  { id: 'timeline-h', label: '横向时间线', category: '时间', purpose: '按时间推进的里程碑或路线图', slots: [3, 6], band: 0.4, gapRatio: 0.01, rendered: true, keywords: ['时间', '里程碑', '路线图', '规划'] },
  { id: 'kpi-cards', label: '指标卡', category: '数据', purpose: '两到四个关键数字卡片', slots: [2, 4], band: 0.32, gapRatio: 0.02, rendered: true, keywords: ['指标', '数字', 'KPI', '看板'] },
  { id: 'funnel-3', label: '三层漏斗', category: '流程', purpose: '逐层收敛的转化过程', slots: [3, 3], band: 0.6, gapRatio: 0.015, rendered: false, keywords: ['漏斗', '转化', '筛选'] },
  { id: 'bar-simple', label: '柱状对比', category: '数据', purpose: '三到五项数值比较', slots: [3, 5], band: 0.5, gapRatio: 0.02, rendered: false, keywords: ['柱状', '比较', '数值'] },
];

export const CATEGORIES: GraphicCategory[] = ['对比', '流程', '循环', '层级', '矩阵', '时间', '数据'];

export function findGraphic(id?: string | null): GraphicDef | undefined {
  if (!id) return undefined;
  return GRAPHICS.find((graphic) => graphic.id === id);
}

export function fitsGraphicSlots(def: GraphicDef, bulletCount: number): boolean {
  const [min, max] = def.slots;
  return bulletCount >= min && bulletCount <= max;
}

/** 给 prompt 的清单，只列已实现渲染的图形 */
export function graphicsForPrompt(): string {
  return GRAPHICS.filter((graphic) => graphic.rendered)
    .map((graphic) => {
      const [min, max] = graphic.slots;
      const span = min === max ? String(min) : `${min}-${max}`;
      return `${graphic.id}（${graphic.label}，${span} 条要点）`;
    })
    .join('、');
}
