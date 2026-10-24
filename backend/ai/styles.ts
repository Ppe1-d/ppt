import type { ContentTypeCode } from '../../shared/types/api';

/**
 * 内容风格预设。
 * 参考 deer-flow 的 ppt-generation skill 风格分层思路，但那里描述的是视觉风格；
 * 我们由主题（shared/lib/themes.ts）+ 版式引擎负责视觉，所以这里约束的是内容结构、语气、篇幅和类型偏好。
 */
export interface SlideStyle {
  id: string;
  label: string;
  description: string;
  /** 该风格配套的主题，仅作建议，不会自动切换用户已选主题 */
  defaultThemeId: string;
  pageRange: [number, number];
  bulletRange: [number, number];
  bulletMaxChars: number;
  tone: string;
  structure: string;
  preferTypes: ContentTypeCode[];
  avoidTypes: ContentTypeCode[];
}

export const STYLES: SlideStyle[] = [
  {
    id: 'business',
    label: '商务汇报',
    description: '结论先行，数据支撑，适合方案汇报与立项',
    defaultThemeId: 'business-flow',
    pageRange: [10, 14],
    bulletRange: [3, 5],
    bulletMaxChars: 24,
    tone: '克制、专业、以事实和数据说话，不堆形容词',
    structure: '每页先给结论再给支撑；开头交代背景与目标，结尾给结论与请求',
    preferTypes: ['T1', 'T3', 'T6', 'T8'],
    avoidTypes: ['T7'],
  },
  {
    id: 'report',
    label: '工作总结',
    description: '进展、数据、问题、下一步，适合周报月报与复盘',
    defaultThemeId: 'minimal-mono',
    pageRange: [10, 14],
    bulletRange: [3, 5],
    bulletMaxChars: 26,
    tone: '客观陈述，讲清完成度与差距，不夸大',
    structure: '目标-进展-数据-问题-下一步；每部分用一页收口',
    preferTypes: ['T1', 'T2', 'T3', 'T6', 'T8'],
    avoidTypes: ['T7'],
  },
  {
    id: 'academic',
    label: '学术汇报',
    description: '研究问题、方法、结果、结论，适合答辩与组会',
    defaultThemeId: 'academic-green',
    pageRange: [8, 12],
    bulletRange: [2, 4],
    bulletMaxChars: 30,
    tone: '严谨、中性，术语不简化，区分事实与推论',
    structure: '研究背景-问题-方法-结果-讨论-结论；关键结论标注证据来源',
    preferTypes: ['T1', 'T2', 'T4', 'T9', 'T8'],
    avoidTypes: ['T5'],
  },
  {
    id: 'creative',
    label: '创意营销',
    description: '短句、观点、画面感，适合品牌发布与提案',
    defaultThemeId: 'creative-minimal',
    pageRange: [6, 10],
    bulletRange: [1, 3],
    bulletMaxChars: 16,
    tone: '有锐度，用短句和具体意象，允许一句口号',
    structure: '一个冲突-一个洞察-一个主张-一个行动；页面之间留白',
    preferTypes: ['T1', 'T5', 'T7'],
    avoidTypes: ['T6'],
  },
  {
    id: 'minimal',
    label: '极简留白',
    description: '少词、多留白，适合高层简报与快速同步',
    defaultThemeId: 'minimal-mono',
    pageRange: [8, 12],
    bulletRange: [2, 3],
    bulletMaxChars: 14,
    tone: '极简，只留结论性短句，删掉所有修饰',
    structure: '一页一个信息点；标题即结论',
    preferTypes: ['T1', 'T5', 'T9'],
    avoidTypes: ['T6', 'T7'],
  },
  {
    id: 'keynote',
    label: '发布会',
    description: '大字、强对比、一句话观点，适合产品发布与演讲',
    defaultThemeId: 'tech-dark',
    pageRange: [6, 9],
    bulletRange: [1, 3],
    bulletMaxChars: 18,
    tone: '有节奏感，敢于短，关键句可以只有一页',
    structure: '痛点-转折-解法-证据-号召；重要观点独占一页',
    preferTypes: ['T1', 'T5', 'T7', 'T9'],
    avoidTypes: ['T6'],
  },
];

export const DEFAULT_STYLE_ID = 'business';

export function resolveStyle(id?: string): SlideStyle {
  return STYLES.find((item) => item.id === id) ?? STYLES.find((item) => item.id === DEFAULT_STYLE_ID)!;
}
