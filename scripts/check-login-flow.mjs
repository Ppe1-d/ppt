/**
 * 登录与生成端到端检查：注册、手改/排序、生成、保存重开、主动中断与断流。
 * 需要用独立数据目录启动一个临时后端（脚本内自己起），不碰真实 users.json。
 * 用法：node scripts/check-login-flow.mjs
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, createWriteStream } from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const PORT = 3310;
const DEBUG_PORT = 9333;
const DATA_DIR = mkdtempSync(path.join(os.tmpdir(), 'ppt-e2e-data-'));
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

const fake = spawn(process.execPath, ['scripts/verify-ai/fake-provider.js'], {
  env: { ...process.env, FAKE_PROVIDER_PORT: '18081' }, stdio: ['ignore', 'pipe', 'pipe'],
});
const fakeLog = createWriteStream(path.join(DATA_DIR, 'fake.log'));
fake.stdout.pipe(fakeLog);
fake.stderr.pipe(fakeLog);

const backend = spawn(process.execPath, ['--import', 'tsx', 'backend/server.ts'], {
  env: {
    ...process.env, PORT: String(PORT), DATA_DIR, DATABASE_URL: '',
    DEEPSEEK_BASE_URL: 'http://127.0.0.1:18081/v1', TAVILY_BASE_URL: 'http://127.0.0.1:18081/search',
  },
  stdio: ['ignore', 'pipe', 'pipe'],
});
const serverLog = createWriteStream(path.join(DATA_DIR, 'server.log'));
backend.stdout.pipe(serverLog);
backend.stderr.pipe(serverLog);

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
  let pageLoaded;
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.method === 'Page.loadEventFired') {
      pageLoaded?.();
      pageLoaded = undefined;
    }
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
    if (result.result?.exceptionDetails) throw new Error(JSON.stringify(result.result.exceptionDetails));
    return result.result?.result?.value;
  };

  const until = (condition) => evaluate(`(async () => {
    for (let i = 0; i < 100; i++) {
      if (${condition}) return true;
      await new Promise((r) => setTimeout(r, 150));
    }
    throw new Error('等待页面状态超时：' + ${JSON.stringify(condition)});
  })()`);
  const project = (id) => evaluate(`fetch('/api/projects/${id}', {headers: {Authorization: 'Bearer ' + localStorage.getItem('token')}}).then(r => r.json()).then(r => r.data)`);
  const click = (label) => evaluate(`[...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(label)}).click()`);
  const fill = (selector, text) => evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, ${JSON.stringify(text)});
    el.dispatchEvent(new Event('input', {bubbles: true}));
  })()`);
  const loadPage = async (method, params = {}) => {
    let timer;
    const loaded = new Promise((resolve, reject) => {
      pageLoaded = resolve;
      timer = setTimeout(() => reject(new Error('等待浏览器载入超时')), 15000);
    });
    try {
      await send(method, params);
      await loaded;
    } finally {
      clearTimeout(timer);
      pageLoaded = undefined;
    }
  };

  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', {width:1440, height:1000, deviceScaleFactor:1, mobile:false});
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

  const makeProject = async (label) => {
    const slides = ['a', 'b', 'c'].map((key) => ({
      id: `source-${key}`, title: key === 'a' ? label : key === 'b' ? '人工核对' : '后续原页',
      bullets: [key === 'a' ? '已确认指标42' : `${key}的原始要点`, '下一条原始要点'],
      contentType: 'T2', alternatives: [], confidence: 0.8, evidence: '测试输入', density: 'sparse',
      layout: 'list', graphic: 'vs-compare', emphasis: ['key', 'muted'], edited: false, contentEdited: false,
    }));
    const input = {name: label, outlineText: '已删除旧章节，不应恢复', references: '', slides, themeId: 'business-flow', aspect: '16:9', status: 'draft'};
    return evaluate(`fetch('/api/projects', {method:'POST', headers:{'Content-Type':'application/json', Authorization:'Bearer ' + localStorage.getItem('token')}, body:JSON.stringify(${JSON.stringify(input)})}).then(r => r.json()).then(r => r.data)`);
  };
  const openProject = async (id, search = false) => {
    const expected = await project(id);
    await evaluate(`localStorage.setItem('ppt.ai.settings', JSON.stringify({provider:'deepseek', keys:{deepseek:'test-key'}, models:{}, style:'business', refine:false, remember:true, search:{enabled:${search}, provider:'tavily', keys:{tavily:'test-key'}}}))`);
    await loadPage('Page.navigate', {url: `http://127.0.0.1:${PORT}/?e2e=${id}#/?project=${id}`});
    await until(`document.querySelector('input[aria-label="项目名称"]')?.value === ${JSON.stringify(expected.name)} && document.body.innerText.includes('已自动保存')`);
  };

  const seeded = await makeProject('待展开内容');
  check('创建测试项目保留图形与文字强调', seeded.slides[0].graphic === 'vs-compare' && seeded.slides[0].emphasis[1] === 'muted');
  await openProject(seeded.id, true);
  await evaluate("[...document.querySelectorAll('li [role=button]')].find(el => el.textContent.includes('人工核对')).click()");
  await click('编辑本页内容');
  await until("document.querySelector('#slide-title') !== null");
  await fill('#slide-title', '已手改标题');
  await fill('#slide-bullets', '人工确认数字42\n人工保留的表述');
  await click('保存');
  await until("document.querySelector('#slide-title') === null");
  await evaluate("document.querySelector('button[aria-label=上移]').click()");
  // 只让下一次保存失败一次，验证自动重试恢复并保存最新资料。
  await evaluate(`(() => {
    const original = window.fetch.bind(window);
    window.saveAttempts = 0;
    window.fetch = (url, init) => {
      if (String(url).endsWith('/api/projects/${seeded.id}') && init?.method === 'PUT') {
        window.saveAttempts++;
        if (window.saveAttempts === 1) return Promise.resolve(new Response(JSON.stringify({success:false, error:{message:'模拟保存失败'}}), {status:503}));
      }
      return original(url, init);
    };
  })()`);
  await fill('#refs-input', '已核实：指标为42，保留这个口径。');
  await until("window.saveAttempts >= 2 && document.body.innerText.includes('已自动保存')");
  const before = await project(seeded.id);
  check('手改文字和顺序已保存', before.slides[0].id === 'source-b' && before.slides[0].contentEdited === true);
  check('保存失败后自动重试最新资料', before.references.includes('42') && await evaluate('window.saveAttempts >= 2'));
  await click('生成完整设计稿');
  await until("document.body.innerText.includes('设计稿完成') && document.body.innerText.includes('已自动保存')");
  const completed = await project(seeded.id);
  check('模型乱序后仍按当前页面顺序合并', completed.slides[0].id === 'source-b' && completed.slides[1].id === 'source-a' && completed.slides.at(-1).id === 'source-c');
  check('手改标题和正文原样保留', completed.slides[0].title === '已手改标题' && completed.slides[0].bullets.join('|') === '人工确认数字42|人工保留的表述');
  check('普通页面允许扩写和拆页', completed.slides.length === 4 && completed.slides[1].title === '整理后的待展开内容' && completed.slides[2].title.endsWith('（续）'));
  check('保留手动选择的版式', completed.slides[1].layout === 'list');
  check('联网来源随当前生成结果保存', completed.sources.length > 0 && completed.sources[0].url === 'https://example.com/a');
  check('已删除旧章节没有恢复', completed.slides.every(s => !s.title.includes('已删除旧章节')));
  await loadPage('Page.reload');
  await until("document.querySelector('#refs-input')?.value.includes('42')");
  check('重新打开恢复资料和手改页面', await evaluate("document.body.innerText.includes('已手改标题') && document.querySelector('#refs-input').value.includes('42')"));

  for (const label of ['慢速生成', '断流生成']) {
    const draft = await makeProject(label);
    await openProject(draft.id);
    await click('生成完整设计稿');
    if (label === '慢速生成') {
      await until("document.body.innerText.includes('已处理 1 页')");
      await click('中断');
    } else await until("document.body.innerText.includes('生成未完成')");
    await until("document.body.innerText.includes('生成完整设计稿') && document.body.innerText.includes('已自动保存')");
    const saved = await project(draft.id);
    check(`${label}保留部分结果与未处理原页`, saved.slides.length === 3 && saved.slides[0].title === `整理后的${label}` && saved.slides[1].title === '人工核对' && saved.slides[2].title === '后续原页');
    check(`${label}未误标为完整生成`, saved.status === 'draft');
    await loadPage('Page.reload');
    await until("document.querySelector('#refs-input') && document.body.innerText.includes('已自动保存')");
    check(`${label}重开可恢复`, await evaluate(`document.body.innerText.includes('整理后的${label}') && document.body.innerText.includes('后续原页')`));
  }
} catch (err) {
  console.log('FAIL  执行异常:', err instanceof Error ? err.message : err);
  failures += 1;
} finally {
  try { ws?.close(); } catch { /* ignore */ }
  edge?.kill();
  backend.kill();
  fake.kill();
  spawnSync(process.platform === 'win32' ? 'taskkill' : 'kill', process.platform === 'win32' ? ['/F', '/T', '/PID', String(backend.pid)] : ['-9', String(backend.pid)], { stdio: 'ignore' });
  await wait(500);
}

console.log('临时数据和日志保留于 ' + DATA_DIR);
console.log(failures === 0 ? '\n登录与生成链路检查通过' : `\n登录与生成链路检查失败 ${failures} 处`);
process.exit(failures === 0 ? 0 : 1);
