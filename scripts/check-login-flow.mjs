/**
 * 登录链路端到端检查：真浏览器（Edge/Chrome）+ CDP，走完 注册 → 自动登录 → 工作台渲染。
 * 需要用独立数据目录启动一个临时后端（脚本内自己起），不碰真实 users.json。
 * 用法：node scripts/check-login-flow.mjs
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const PORT = 3310;
const DEBUG_PORT = 9333;
const DATA_DIR = path.join(os.tmpdir(), 'ppt-e2e-data');
const DIST = path.resolve('frontend/dist');

const browsers = [
  `${process.env['ProgramFiles(x86)']}\\Microsoft\\Edge\\Application\\msedge.exe`,
  `${process.env.ProgramFiles}\\Microsoft\\Edge\\Application\\msedge.exe`,
  `${process.env.ProgramFiles}\\Google\\Chrome\\Application\\chrome.exe`,
  `${process.env['ProgramFiles(x86)']}\\Google\\Chrome\\Application\\chrome.exe`,
];
const browser = browsers.find((candidate) => candidate && existsSync(candidate));
if (!browser) {
  console.log('跳过：没找到 Edge/Chrome');
  process.exit(0);
}
if (!existsSync(path.join(DIST, 'index.html'))) {
  console.log('FAIL  没有 frontend/dist，请先构建');
  process.exit(1);
}

rmSync(DATA_DIR, { recursive: true, force: true });
mkdirSync(DATA_DIR, { recursive: true });

const backend = spawn(process.execPath, ['--import', 'tsx', 'backend/server.ts'], {
  env: { ...process.env, PORT: String(PORT), DATA_DIR, DATABASE_URL: '' },
  stdio: 'ignore',
});

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(url, attempts = 40) {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url);
      if (res.status < 500) return true;
    } catch {
      // 继续等
    }
    await wait(500);
  }
  return false;
}

let edge;
let ws;
let failures = 0;
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? ` = ${detail}` : ''}`);
  if (!ok) failures += 1;
};

try {
  const backendUp = await waitFor(`http://127.0.0.1:${PORT}/`);
  check('临时后端已启动', backendUp);

  edge = spawn(
    browser,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      `--remote-debugging-port=${DEBUG_PORT}`,
      `--user-data-dir=${path.join(DATA_DIR, 'profile')}`,
      `http://127.0.0.1:${PORT}/#/login`,
    ],
    { stdio: 'ignore' },
  );

  let targets = [];
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`);
      targets = await res.json();
      if (targets.some((t) => t.type === 'page' && t.webSocketDebuggerUrl)) break;
    } catch {
      // 等调试端口就绪
    }
    await wait(400);
  }
  const page = targets.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
  check('拿到调试目标', Boolean(page));
  if (!page) throw new Error('no target');

  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = reject;
  });

  let nextId = 1;
  const pending = new Map();
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  };
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const id = nextId++;
      pending.set(id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });

  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    return result.result?.result?.value;
  };

  await send('Runtime.enable');
  await wait(1200);

  const loginText = await evaluate('document.body.innerText');
  check('登录页已渲染', typeof loginText === 'string' && loginText.includes('登录'));

  const email = `e2e-${Date.now()}@example.com`;
  const registered = await evaluate(`(async () => {
    const setVal = (el, value) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const toggle = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('注册'));
    if (toggle) toggle.click();
    await new Promise((r) => setTimeout(r, 300));
    const inputs = document.querySelectorAll('input');
    setVal(inputs[0], ${JSON.stringify(email)});
    setVal(inputs[1], 'passw0rd123');
    await new Promise((r) => setTimeout(r, 200));
    const submit = document.querySelector('button[type="submit"]');
    submit.click();
    await new Promise((r) => setTimeout(r, 2500));
    return location.hash + ' | ' + document.body.innerText.slice(0, 160);
  })()`);

  check('注册后离开登录页', typeof registered === 'string' && !registered.includes('#/login'), String(registered).slice(0, 60));
  check('进入工作台', typeof registered === 'string' && registered.includes('大纲解析'), String(registered).slice(0, 80));

  const tokenSaved = await evaluate("!!localStorage.getItem('token')");
  check('token 已保存', tokenSaved === true);

  const apiMe = await evaluate(`(async () => {
    const res = await fetch('/api/auth/me', { headers: { Authorization: 'Bearer ' + localStorage.getItem('token') } });
    const body = await res.json();
    return res.status + ':' + (body?.data?.user?.email || '');
  })()`);
  check('登录态可用', String(apiMe).startsWith('200:'), String(apiMe));
} catch (err) {
  console.log('FAIL  执行异常:', err instanceof Error ? err.message : err);
  failures += 1;
} finally {
  try { ws?.close(); } catch { /* ignore */ }
  edge?.kill();
  backend.kill();
  spawnSync(process.platform === 'win32' ? 'taskkill' : 'kill', process.platform === 'win32' ? ['/F', '/T', '/PID', String(backend.pid)] : ['-9', String(backend.pid)], { stdio: 'ignore' });
  await wait(500);
}

console.log(failures === 0 ? '\n登录链路检查通过' : `\n登录链路检查失败 ${failures} 处`);
process.exit(failures === 0 ? 0 : 1);
