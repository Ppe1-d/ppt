/**
 * 前端启动冒烟：用系统自带的 Edge/Chrome 无头模式截图，确认页面真的渲染出来了。
 * jsdom 不执行 ES module，所以用真浏览器；没有浏览器时脚本会明确跳过而不是误报通过。
 * 用法：node scripts/check-frontend-boot.mjs [url]
 */
import { spawnSync } from 'node:child_process';
import { accessSync, mkdirSync, existsSync, statSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const url = process.argv[2] || 'http://127.0.0.1:3000/';
const candidates = [
  `${process.env['ProgramFiles(x86)']}\\Microsoft\\Edge\\Application\\msedge.exe`,
  `${process.env.ProgramFiles}\\Microsoft\\Edge\\Application\\msedge.exe`,
  `${process.env.ProgramFiles}\\Google\\Chrome\\Application\\chrome.exe`,
  `${process.env['ProgramFiles(x86)']}\\Google\\Chrome\\Application\\chrome.exe`,
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
];

const browser = candidates.find((candidate) => candidate && existsSync(candidate));
if (!browser) {
  console.log('跳过：没找到 Edge/Chrome，无法做启动冒烟');
  process.exit(0);
}

const outDir = path.join(os.tmpdir(), 'ppt-boot-check');
mkdirSync(outDir, { recursive: true });
const shot = path.join(outDir, `boot-${Date.now()}.png`);

const result = spawnSync(
  browser,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--hide-scrollbars',
    '--window-size=1440,900',
    '--virtual-time-budget=9000',
    `--screenshot=${shot}`,
    url,
  ],
  { encoding: 'utf8', timeout: 60000 },
);

if (result.status !== 0) {
  console.log('浏览器退出码', result.status, result.stderr?.slice(0, 300) ?? '');
}

// 个别版本的无头浏览器在进程退出后才把文件刷到磁盘，这里轮询最多 4 秒
for (let i = 0; i < 40 && !existsSync(shot); i++) {
  await new Promise((resolve) => setTimeout(resolve, 100));
}

if (!existsSync(shot)) {
  console.log('FAIL  没有生成截图，页面可能加载失败');
  process.exit(1);
}

accessSync(shot);
const size = statSync(shot).size;
// 纯白页压缩后通常只有几 KB；正常渲染的界面在 15KB 以上
const ok = size > 15000;
console.log(`截图: ${shot}`);
console.log(`大小: ${size} 字节`);
console.log(ok ? 'PASS  页面有实际渲染内容' : 'FAIL  截图过小，疑似白屏');
console.log('注意：这是「有没有渲染」的粗检，不能替代人工确认布局是否正确');
process.exit(ok ? 0 : 1);
