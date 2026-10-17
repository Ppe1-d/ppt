import type { Slide } from '../types/api';

export type ThemeScene = 'business' | 'academic' | 'creative' | 'minimal';

export interface Theme {
  id: string;
  name: string;
  scene: ThemeScene;
  reason: string;
  keywords: string[];
  dataFriendly: boolean;
  colors: {
    primary: string;
    secondary: string;
    accent: string;
    background: string;
    surface: string;
    text: string;
    textMuted: string;
  };
  fonts: { title: string; body: string; stack: string };
}

const YAHEI = '"Microsoft YaHei", "PingFang SC", "Source Han Sans SC", "Noto Sans SC", system-ui, sans-serif';
const SONG = '"SimSun", "Songti SC", "Source Han Serif SC", "Noto Serif SC", serif';

export const THEMES: Theme[] = [
  {
    id: 'business-flow',
    name: '商务流光',
    scene: 'business',
    reason: '适合技术汇报，冷色系强化理性感',
    keywords: ['技术', '方案', '市场', '行业', '增长', '战略', '汇报', 'AI', '智能', '主题', '规模'],
    dataFriendly: true,
    colors: { primary: '#0A5CFF', secondary: '#1E293B', accent: '#7C3AED', background: '#F8FAFC', surface: '#FFFFFF', text: '#0F172A', textMuted: '#475569' },
    fonts: { title: 'Microsoft YaHei', body: 'Microsoft YaHei', stack: YAHEI },
  },
  {
    id: 'creative-minimal',
    name: '创意极简',
    scene: 'creative',
    reason: '高对比度，突出核心观点',
    keywords: ['创意', '设计', '品牌', '产品', '发布', '用户', '体验', '营销', '故事'],
    dataFriendly: false,
    colors: { primary: '#7C3AED', secondary: '#111827', accent: '#DB2777', background: '#FDF2F8', surface: '#FFFFFF', text: '#111827', textMuted: '#4B5563' },
    fonts: { title: 'Microsoft YaHei', body: 'Microsoft YaHei', stack: YAHEI },
  },
  {
    id: 'academic-green',
    name: '学术青翺',
    scene: 'academic',
    reason: '稳重清晰，适合课程答辩与研究汇报',
    keywords: ['研究', '课程', '论文', '答辩', '教学', '实验', '方法', '结论', '文献', '学习'],
    dataFriendly: true,
    colors: { primary: '#0F766E', secondary: '#134E4A', accent: '#B45309', background: '#F0FDFA', surface: '#FFFFFF', text: '#0F172A', textMuted: '#475569' },
    fonts: { title: 'SimSun', body: 'Microsoft YaHei', stack: SONG },
  },
  {
    id: 'tech-dark',
    name: '深空科技',
    scene: 'business',
    reason: '深色背景，适合技术发布与数据展示',
    keywords: ['技术', '架构', '代码', '平台', '数据', 'AI', '大模型', '算法', '云'],
    dataFriendly: true,
    colors: { primary: '#38BDF8', secondary: '#E2E8F0', accent: '#A78BFA', background: '#0F172A', surface: '#1E293B', text: '#F1F5F9', textMuted: '#CBD5E1' },
    fonts: { title: 'Microsoft YaHei', body: 'Microsoft YaHei', stack: YAHEI },
  },
  {
    id: 'warm-sunrise',
    name: '暖阳提案',
    scene: 'business',
    reason: '暖色系亲和力强，适合客户提案与销售汇报',
    keywords: ['提案', '客户', '销售', '服务', '合作', '报价', '项目', '市场', '品牌'],
    dataFriendly: false,
    colors: { primary: '#C2410C', secondary: '#431407', accent: '#0F766E', background: '#FFF7ED', surface: '#FFFFFF', text: '#1C1917', textMuted: '#57534E' },
    fonts: { title: 'Microsoft YaHei', body: 'Microsoft YaHei', stack: YAHEI },
  },
  {
    id: 'minimal-mono',
    name: '黑白极简',
    scene: 'minimal',
    reason: '克制留白，让内容本身说话',
    keywords: ['总结', '复盘', '计划', '报告', '简报', '周会', '立项'],
    dataFriendly: false,
    colors: { primary: '#111827', secondary: '#111827', accent: '#2563EB', background: '#FFFFFF', surface: '#F3F4F6', text: '#111827', textMuted: '#4B5563' },
    fonts: { title: 'Microsoft YaHei', body: 'Microsoft YaHei', stack: YAHEI },
  },
];

export const DEFAULT_THEME_ID = 'business-flow';

export function getTheme(id: string): Theme {
  return THEMES.find((t) => t.id === id) || THEMES[0];
}

function luminance(hex: string): number {
  const n = parseInt(hex.replace('#', ''), 16);
  const channels = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

export function contrastRatio(fg: string, bg: string): number {
  const a = luminance(fg);
  const b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export function themeContrast(theme: Theme): number {
  return Math.round(contrastRatio(theme.colors.text, theme.colors.background) * 10) / 10;
}

/** Rank themes by keyword overlap and content-type distribution, then return a rotating window of 4. */
export function recommendThemes(slides: Slide[], batch: number, scene: ThemeScene | 'all' = 'all'): Theme[] {
  const text = slides.map((s) => `${s.title} ${s.bullets.join(' ')}`).join(' ');
  const dataShare = slides.length ? slides.filter((s) => ['T3', 'T4', 'T9'].includes(s.contentType)).length / slides.length : 0;
  const pool = scene === 'all' ? THEMES : THEMES.filter((t) => t.scene === scene);
  const source = pool.length >= 3 ? pool : THEMES;
  const scored = source
    .map((theme, idx) => ({
      theme,
      score: theme.keywords.filter((k) => text.toLowerCase().includes(k.toLowerCase())).length * 2 + (theme.dataFriendly ? dataShare * 4 : 0) - idx * 0.01,
    }))
    .sort((a, b) => b.score - a.score)
    .map((x) => x.theme);
  const count = Math.min(4, scored.length);
  const start = (batch * 2) % scored.length;
  return Array.from({ length: count }, (_, i) => scored[(start + i) % scored.length]);
}
