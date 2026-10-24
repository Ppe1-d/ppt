import JSZip from 'jszip';

/**
 * pptx 页面切换效果。
 * pptxgenjs 没有任何动效 API（dist 与 types 里搜 transition/animation 均为零命中），
 * 只能在生成后改包：解压 → 往每页 slideN.xml 的 </p:sld> 前插 <p:transition> → 重新打包。
 * 逐元素入场动画是 <p:timing>，结构复杂、写错易损坏文件，这里不做。
 */
export type TransitionKind = 'none' | 'fade' | 'push' | 'wipe' | 'split' | 'cover' | 'zoom' | 'flip';

const TRANSITIONS: Record<Exclude<TransitionKind, 'none'>, string> = {
  fade: '<p:transition spd="med"><p:fade/></p:transition>',
  push: '<p:transition spd="med"><p:push dir="l"/></p:transition>',
  wipe: '<p:transition spd="med"><p:wipe dir="l"/></p:transition>',
  split: '<p:transition spd="med"><p:split orient="horz" dir="out"/></p:transition>',
  cover: '<p:transition spd="med"><p:cover dir="u"/></p:transition>',
  zoom: '<p:transition spd="med"><p:zoom dir="in"/></p:transition>',
  flip: '<p:transition spd="med"><p:flip dir="l"/></p:transition>',
};

export const PPTX_TRANSITION_KINDS = Object.keys(TRANSITIONS) as TransitionKind[];

export interface TransitionsResult {
  data: ArrayBuffer;
  slidesPatched: number;
  slidesTotal: number;
}

export async function injectSlideTransitions(
  source: ArrayBuffer,
  kind: TransitionKind,
): Promise<TransitionsResult> {
  if (kind === 'none') {
    return { data: source, slidesPatched: 0, slidesTotal: 0 };
  }

  const zip = await JSZip.loadAsync(source);
  const slideNames = Object.keys(zip.files).filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name));
  let patched = 0;

  for (const name of slideNames) {
    const file = zip.file(name);
    if (!file) continue;
    const xml = await file.async('string');
    if (xml.includes('<p:transition')) continue;
    if (!xml.includes('</p:sld>')) continue;

    zip.file(name, xml.replace('</p:sld>', `${TRANSITIONS[kind]}</p:sld>`));
    patched += 1;
  }

  const data = await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
  return { data, slidesPatched: patched, slidesTotal: slideNames.length };
}

export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
