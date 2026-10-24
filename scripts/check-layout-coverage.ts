/**
 * 版式覆盖自检：LAYOUT_IDS 里的每种版式都必须在预览、导出、缩略图、prompt 四处实现，
 * 避免出现「模型能选但渲染不出来」或「预览有、导出没有」的漏项。
 */
import { readFileSync } from 'fs';
import { LAYOUT_IDS } from '../shared/lib/slideRules';

const files = {
  preview: 'frontend/src/components/custom/SlidePreview.tsx',
  export: 'frontend/src/lib/pptxExport.ts',
  thumb: 'frontend/src/components/custom/ThemePanel.tsx',
  prompt: 'backend/ai/prompt.ts',
};

const sources = Object.fromEntries(
  Object.entries(files).map(([key, path]) => [key, readFileSync(path, 'utf8')]),
) as Record<keyof typeof files, string>;

let failures = 0;
function check(label: string, ok: boolean) {
  if (ok) console.log(`PASS  ${label}`);
  else {
    console.log(`FAIL  ${label}`);
    failures += 1;
  }
}

check('版式数量 ≥ 10', LAYOUT_IDS.length >= 10);

for (const id of LAYOUT_IDS) {
  check(`preview 实现 ${id}`, sources.preview.includes(`layout === '${id}'`));
  check(`export 实现 ${id}`, sources.export.includes(`layout === '${id}'`));
  check(`缩略图实现 ${id}`, sources.thumb.includes(`layout === '${id}'`));
  check(`prompt 列出 ${id}`, sources.prompt.includes(id));
}

console.log(failures === 0 ? `\n版式覆盖自检通过（${LAYOUT_IDS.length} 种）` : `\n版式覆盖自检失败 ${failures} 处`);
process.exit(failures === 0 ? 0 : 1);
