import type { ContentTypeCode } from '../types/api';

/**
 * 内容风格预设（模板库的「内容侧」）。
 * 视觉侧由 shared/lib/themes.ts 的主题负责；这里约束页数、篇幅、语气、结构与类型偏好。
 * 后端 prompt 与前端设置弹窗共用这一份，避免两边各写一遍。
 */
export interface SlideStyle {
  id: string;
  label: string;
  description: string;
  /** 建议主题 id，仅作推荐，不自动切换用户已选主题 */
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
    preferTypes: ['T1', 'T3', 'T4', 'T6', 'T8', 'T9'],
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
    preferTypes: ['T1', 'T2', 'T3', 'T4', 'T6', 'T8'],
    avoidTypes: ['T7'],
  },
  {
    id: 'academic',
    label: '学术汇报',
    description: '研究问题、方法、结果、结论，适合答辩与组会',
    defaultThemeId: 'solar-paper',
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
    defaultThemeId: 'league-neon',
    pageRange: [6, 9],
    bulletRange: [1, 3],
    bulletMaxChars: 18,
    tone: '有节奏感，敢于短，关键句可以只有一页',
    structure: '痛点-转折-解法-证据-号召；重要观点独占一页',
    preferTypes: ['T1', 'T5', 'T7', 'T9'],
    avoidTypes: ['T6'],
  },
  {
    id: 'tech',
    label: '技术架构',
    description: '架构、链路、指标，适合技术评审与方案对齐',
    defaultThemeId: 'uncover-slate',
    pageRange: [8, 12],
    bulletRange: [3, 4],
    bulletMaxChars: 26,
    tone: '精确，讲清约束与取舍，避免营销词',
    structure: '现状-目标-方案-链路-风险-资源；每张架构页配一句结论',
    preferTypes: ['T1', 'T4', 'T6', 'T9'],
    avoidTypes: ['T7'],
  },
  {
    id: 'proposal',
    label: '客户提案',
    description: '痛点、方案、收益、报价，适合对外提案',
    defaultThemeId: 'warm-sunrise',
    pageRange: [8, 12],
    bulletRange: [3, 4],
    bulletMaxChars: 22,
    tone: '站在客户视角，先讲收益再讲功能',
    structure: '理解-痛点-方案-价值-案例-下一步',
    preferTypes: ['T1', 'T3', 'T5', 'T8'],
    avoidTypes: ['T6'],
  },
  {
    id: 'lecture',
    label: '教学授课',
    description: '知识点、示例、练习，适合课程与培训',
    defaultThemeId: 'serif-ink',
    pageRange: [10, 16],
    bulletRange: [2, 4],
    bulletMaxChars: 30,
    tone: '讲解感，多用例子和设问，避免长术语串',
    structure: '引入-知识点-示例-易错点-小结-练习',
    preferTypes: ['T1', 'T2', 'T4', 'T5', 'T9'],
    avoidTypes: [],
  },
  {
    id: 'pitch',
    label: '融资路演',
    description: '问题、解法、市场、数据、团队，适合路演',
    defaultThemeId: 'night-amber',
    pageRange: [6, 10],
    bulletRange: [2, 3],
    bulletMaxChars: 18,
    tone: '有信念但不夸张，数字要能自证',
    structure: '问题-解法-市场-数据-竞争-团队-诉求',
    preferTypes: ['T1', 'T3', 'T7', 'T9'],
    avoidTypes: ['T6'],
  },
];

export const DEFAULT_STYLE_ID = 'business';

export function resolveStyle(id?: string): SlideStyle {
  return STYLES.find((item) => item.id === id) ?? STYLES.find((item) => item.id === DEFAULT_STYLE_ID)!;
}
