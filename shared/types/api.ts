// Shared API types — single source of truth for frontend ↔ backend contracts.
// Define ALL API request/response interfaces here and import them in both
// backend routes and frontend services.

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

export interface ApiErrorBody {
  code: string;
  message: string;
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  error?: ApiErrorBody;
}

export type ContentTypeCode = 'T1' | 'T2' | 'T3' | 'T4' | 'T5' | 'T6' | 'T7' | 'T8' | 'T9';
export type Density = 'sparse' | 'moderate' | 'dense';
/** 要点的重要程度：key 强调（放大加粗）、normal 常规、muted 弱化（缩小变灰） */
export type EmphasisLevel = 'key' | 'normal' | 'muted';
export type LayoutId =
  | 'center'
  | 'list'
  | 'two-col'
  | 'visual'
  | 'cards'
  | 'numbered'
  | 'sidebar'
  | 'stat-left'
  | 'timeline-v'
  | 'statement';
export type AspectRatio = '16:9' | '4:3';
export type ProjectStatus = 'draft' | 'generated' | 'exported';

export interface Slide {
  id: string;
  title: string;
  bullets: string[];
  /** 与 bullets 一一对应的重要程度；缺省视为 normal，长度不足时按 normal 补齐 */
  emphasis?: EmphasisLevel[];
  contentType: ContentTypeCode;
  alternatives: ContentTypeCode[];
  confidence: number;
  evidence: string;
  density: Density;
  /** null means automatic layout selection */
  layout: LayoutId | null;
  /** 图形 id（见 shared/lib/graphics.ts）；null 或不填表示不画图形 */
  graphic?: string | null;
  /** true when the user corrected this node manually */
  edited: boolean;
  /** 用户改过正文时保留文字；旧项目缺省时沿用 edited。 */
  contentEdited?: boolean;
}

export interface ParseMeta {
  provider: 'local-rule' | 'basic';
  confidenceAvg: number;
  slideCount: number;
  warnings: string[];
}

export interface ParseResult {
  slides: Slide[];
  meta: ParseMeta;
}

export interface ParseRequest {
  text: string;
}

export interface ProjectInput {
  name: string;
  /** 联网检索用到的来源，随项目保存 */
  sources?: Array<{ title: string; url: string }>;
  outlineText: string;
  references?: string;
  slides: Slide[];
  themeId: string;
  aspect: AspectRatio;
  status: ProjectStatus;
}

export interface Project extends ProjectInput {
  id: string;
  exportCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectSummary {
  id: string;
  name: string;
  status: ProjectStatus;
  themeId: string;
  aspect: AspectRatio;
  slideCount: number;
  firstTitle: string;
  exportCount: number;
  updatedAt: string;
}
