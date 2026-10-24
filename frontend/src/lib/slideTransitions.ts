import type { TransitionKind } from '@/lib/pptxTransitions';

/**
 * 演示模式的页面转场预设。
 * split-out 会把旧页裁成左右两半分别飞走，因此需要额外渲染两层（见 PresentationMode）。
 * pptxKind 是导出时写进 pptx 的切换效果，PowerPoint 支持的样式有限，这里做近似映射。
 */
export interface TransitionPreset {
  id: string;
  label: string;
  /** 新页进场动画类 */
  enter: string;
  /** 旧页退场动画类；split-out 用两半各自的类 */
  exit?: string;
  /** split-out 专用：左半 / 右半 */
  split?: { left: string; right: string };
  durationMs: number;
  pptxKind: TransitionKind;
}

export const TRANSITION_PRESETS: TransitionPreset[] = [
  { id: 'fade', label: '淡入淡出', enter: 'st-enter-fade', exit: 'st-exit-fade', durationMs: 380, pptxKind: 'fade' },
  { id: 'rise', label: '上浮入场', enter: 'st-enter-rise', exit: 'st-exit-fade', durationMs: 420, pptxKind: 'cover' },
  { id: 'push', label: '横向推进', enter: 'st-enter-push', exit: 'st-exit-push', durationMs: 460, pptxKind: 'push' },
  { id: 'zoom', label: '缩放聚焦', enter: 'st-enter-zoom', exit: 'st-exit-zoom', durationMs: 440, pptxKind: 'zoom' },
  { id: 'blur', label: '模糊过渡', enter: 'st-enter-blur', exit: 'st-exit-blur', durationMs: 520, pptxKind: 'fade' },
  { id: 'rotate', label: '旋转消失', enter: 'st-enter-fade', exit: 'st-exit-rotate', durationMs: 520, pptxKind: 'flip' },
  {
    id: 'split',
    label: '左右分开飞走',
    enter: 'st-enter-fade',
    split: { left: 'st-split-left', right: 'st-split-right' },
    durationMs: 560,
    pptxKind: 'split',
  },
];

const STORAGE_KEY = 'ppt.transition';
const DEFAULT_ID = 'fade';

export function loadTransitionPreset(): TransitionPreset {
  try {
    const id = window.localStorage.getItem(STORAGE_KEY);
    return TRANSITION_PRESETS.find((preset) => preset.id === id) ?? TRANSITION_PRESETS[0];
  } catch {
    return TRANSITION_PRESETS[0];
  }
}

export function saveTransitionPreset(id: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, id);
  } catch {
    // 存储不可用时只用当前会话的选择，不影响演示
  }
}

export function getDefaultTransition(): TransitionPreset {
  return TRANSITION_PRESETS.find((preset) => preset.id === DEFAULT_ID) ?? TRANSITION_PRESETS[0];
}
