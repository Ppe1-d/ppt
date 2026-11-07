import type { Slide } from '../types/api';

export interface GeneratedPage {
  slide: Slide;
  sourceId?: string;
}

export function preservesContent(slide: Slide): boolean {
  return slide.contentEdited ?? slide.edited;
}

/** 按当前结构合并生成结果；未生成的页面和手改文字始终保留。 */
export function mergeGenerationDraft(sources: Slide[], generated: GeneratedPage[]): Slide[] {
  return sources.flatMap((source) => {
    if (preservesContent(source)) return [source];
    const pages = generated.filter((page) => page.sourceId === source.id).map((page) => page.slide);
    return pages.length > 0 ? pages : [source];
  });
}
