/**
 * 演示模式转场自检：预设里的动画类必须真的存在于 transitions.css，
 * 且映射到 pptx 的切换效果必须是 pptxTransitions 里实现过的。
 * 只验证配置一致性，不能验证动画观感。
 */
import { readFileSync } from 'fs';
import { TRANSITION_PRESETS } from '../frontend/src/lib/slideTransitions';
import { PPTX_TRANSITION_KINDS } from '../frontend/src/lib/pptxTransitions';

let failures = 0;
const css = readFileSync('frontend/src/styles/transitions.css', 'utf8');

function check(label: string, ok: boolean, detail = '') {
  if (ok) console.log(`PASS  ${label}${detail ? ` = ${detail}` : ''}`);
  else {
    console.log(`FAIL  ${label}${detail ? ` = ${detail}` : ''}`);
    failures += 1;
  }
}

check('预设数量', TRANSITION_PRESETS.length >= 5, String(TRANSITION_PRESETS.length));
check('id 无重复', new Set(TRANSITION_PRESETS.map((p) => p.id)).size === TRANSITION_PRESETS.length);

for (const preset of TRANSITION_PRESETS) {
  const classes = [preset.enter, preset.exit, preset.split?.left, preset.split?.right].filter(Boolean) as string[];
  for (const cls of classes) {
    check(`${preset.id} 的 .${cls} 已定义`, css.includes(`.${cls} {`));
  }
  check(`${preset.id} 映射到已实现的 pptx 切换`, PPTX_TRANSITION_KINDS.includes(preset.pptxKind), preset.pptxKind);
  check(`${preset.id} 时长在 200-900ms`, preset.durationMs >= 200 && preset.durationMs <= 900, `${preset.durationMs}ms`);
}

const split = TRANSITION_PRESETS.find((p) => p.id === 'split');
check('split 预设是两半动画', Boolean(split?.split?.left && split?.split?.right));

console.log(failures === 0 ? '\n转场配置自检通过' : `\n转场配置自检失败 ${failures} 处`);
process.exit(failures === 0 ? 0 : 1);
