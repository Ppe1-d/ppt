import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import html2canvas from 'html2canvas';
import SlidePreview from '@/components/custom/SlidePreview';
import type { AspectRatio, Slide } from '@shared/types/api';
import type { Theme } from '@shared/lib/themes';

export interface SlideShot {
  index: number;
  dataUrl: string;
}

/**
 * 把每页渲染成 JPEG 数据 URL，供第二轮视觉复核使用。
 * 做法：离屏挂一个 React 根，最多渲染前 12 页，再逐页 html2canvas。
 * 用离屏渲染而不是截当前预览，是因为预览一次只渲染一页。
 */
export async function captureSlides(
  slides: Slide[],
  theme: Theme,
  aspect: AspectRatio,
  width = 960,
  signal?: AbortSignal,
): Promise<SlideShot[]> {
  if (slides.length === 0) return [];
  signal?.throwIfAborted();

  const host = document.createElement('div');
  host.style.cssText = `position:fixed;left:-20000px;top:0;width:${width}px;background:${theme.colors.background};`;
  document.body.appendChild(host);
  const root = createRoot(host);

  root.render(
    createElement(
      'div',
      null,
      slides.slice(0, 12).map((slide, i) =>
        createElement(
          'div',
          { key: slide.id || `slide-${i}`, 'data-shot': String(i), style: { width: `${width}px` } },
          createElement(SlidePreview, { slide, theme, aspect, index: i, total: slides.length }),
        ),
      ),
    ),
  );

  // 等两帧，确保布局与字体度量完成
  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

  const shots: SlideShot[] = [];
  try {
    const nodes = Array.from(host.querySelectorAll('[data-shot]'));
    for (const node of nodes) {
      signal?.throwIfAborted();
      const canvas = await html2canvas(node as HTMLElement, {
        backgroundColor: theme.colors.background,
        scale: 1,
        logging: false,
        useCORS: false,
      });
      shots.push({
        index: Number(node.getAttribute('data-shot')),
        dataUrl: canvas.toDataURL('image/jpeg', 0.82),
      });
    }
    signal?.throwIfAborted();
  } finally {
    root.unmount();
    host.remove();
  }

  return shots;
}
