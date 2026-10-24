/**
 * 导出件切换动效自检：生成 pptx → 注入 <p:transition> → 解包核对每页 XML。
 * 只验证包结构与 XML，无法在 PowerPoint/WPS 里验证实际播放效果。
 * 用法：npx tsx scripts/check-pptx-transition.ts
 */
import PptxGenJS from 'pptxgenjs';
import JSZip from 'jszip';
import { injectSlideTransitions } from '../frontend/src/lib/pptxTransitions';

let failures = 0;

function check(label: string, ok: boolean, detail = '') {
  if (ok) console.log(`PASS  ${label}${detail ? ` = ${detail}` : ''}`);
  else {
    console.log(`FAIL  ${label}${detail ? ` = ${detail}` : ''}`);
    failures += 1;
  }
}

async function main() {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  for (let i = 0; i < 3; i++) {
    const slide = pptx.addSlide();
    slide.addText(`第 ${i + 1} 页`, { x: 1, y: 1, w: 4, h: 1, fontSize: 24 });
  }

  const raw = (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer;
  const before = await JSZip.loadAsync(raw);
  const slideNames = Object.keys(before.files).filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name));
  check('生成的 pptx 有 3 页', slideNames.length === 3, String(slideNames.length));

  const injected = await injectSlideTransitions(raw, 'fade');
  check('注入页数', injected.slidesPatched === 3, String(injected.slidesPatched));
  check('总页数', injected.slidesTotal === 3, String(injected.slidesTotal));

  const after = await JSZip.loadAsync(injected.data);
  const afterNames = Object.keys(after.files);
  check('包内条目数未变', afterNames.length === Object.keys(before.files).length, `${Object.keys(before.files).length} -> ${afterNames.length}`);

  let withTransition = 0;
  for (const name of slideNames) {
    const xml = await after.file(name)!.async('string');
    if (xml.includes('<p:transition') && xml.includes('<p:fade/>')) withTransition += 1;
    if (!xml.trimEnd().endsWith('</p:sld>')) {
      console.log(`FAIL  ${name} 结尾结构异常`);
      failures += 1;
    }
  }
  check('每页都含切换节点', withTransition === 3, String(withTransition));

  for (const kind of ['push', 'wipe', 'split', 'cover', 'zoom', 'flip'] as const) {
    const result = await injectSlideTransitions(raw, kind);
    const loaded = await JSZip.loadAsync(result.data);
    const xml = await loaded.file('ppt/slides/slide1.xml')!.async('string');
    check(`${kind} 注入成功`, result.slidesPatched === 3 && xml.includes('<p:transition'), String(result.slidesPatched));
  }

  const none = await injectSlideTransitions(raw, 'none');
  check('kind=none 不修改包', none.slidesPatched === 0);

  const again = await injectSlideTransitions(injected.data, 'wipe');
  check('重复注入时跳过已有切换', again.slidesPatched === 0, String(again.slidesPatched));

  console.log(failures === 0 ? '\n切换动效自检通过' : `\n切换动效自检失败 ${failures} 处`);
  process.exit(failures === 0 ? 0 : 1);
}

void main();
