// 本地假 OpenAI 兼容服务：覆盖 chat / 流式 chat / generate / 流式 generate
// 由 scripts/verify-ai/verify.sh 启动，端口 18080
const http = require('http');

const PLAN_SLIDES = [
  { title: '市场背景', bullets: ['规模从 80 亿增长到 120 亿', 'CAGR 保持 25% 以上'], contentType: 'T2' },
  { title: '核心痛点', bullets: ['选模板耗时过长', '逐页调版效率低', '风格不统一'], contentType: 'T5' },
  { title: '下一步', bullets: ['一键生成专业设计稿', '导出 pptx 后微调'], contentType: 'T8' },
];

const DENSE_SLIDES = [
  {
    title: '密集内容页',
    bullets: [
      '2025 年第一季度营收达到 12.4 亿元，同比增长 38.2%',
      '企业客户数量从 1200 家增长至 2150 家，净增 950 家',
      '平均客单价提升 15.7%，达到每客户每年 57.6 万元',
      '续费率维持在 92.3% 的高位，高于行业平均的 78%',
      '海外市场收入占比从 8% 提升到 21%，覆盖 14 个国家',
      '研发投入占营收比例稳定在 24% 左右，累计申请专利 316 项',
    ],
    contentType: 'T6',
  },
];

function sse(res, payload) {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

async function sendJsonArrayAsStream(res, slides, chunkSize = 17, slow = false, disconnect = false) {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
  const text = JSON.stringify(slides);
  let paused = false;
  for (let i = 0; i < text.length; i += chunkSize) {
    if (res.destroyed) return;
    sse(res, { choices: [{ delta: { content: text.slice(i, i + chunkSize) } }] });
    if (!paused && (slow || disconnect) && i + chunkSize > JSON.stringify(slides[0]).length + 1) {
      paused = true;
      if (disconnect) {
        await new Promise((r) => setTimeout(r, 150));
        return res.destroy();
      }
      await new Promise((r) => setTimeout(r, 5000));
    }
    await new Promise((r) => setTimeout(r, 8));
  }
  res.write('data: [DONE]\n\n');
  res.end();
}

const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', async () => {
    const url = req.url || '';
    const auth = req.headers.authorization;
    if (url.endsWith('/search') && req.method === 'POST') {
      let parsed = {};
      try { parsed = JSON.parse(body || '{}'); } catch { parsed = {}; }
      if (parsed.api_key !== 'test-key' && auth !== 'Bearer test-key') {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ detail: { error: 'bad search key' } }));
      }
      console.log('SEARCH query=%s limit=%s', parsed.query, parsed.max_results);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(
        JSON.stringify({
          results: [
            { title: '行业报告 A', url: 'https://example.com/a', content: '检索片段：2025 年市场规模 120 亿元' },
            { title: '行业报告 B', url: 'https://example.com/b', content: '检索片段：同比增长 50%' },
          ],
        }),
      );
    }
    if (url.endsWith('/models')) {
      if (auth && auth !== 'Bearer test-key') {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: { message: 'bad key: ' + auth } }));
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(
        JSON.stringify({
          object: 'list',
          data: [{ id: 'deepseek-reasoner', object: 'model' }, { id: 'deepseek-chat', object: 'model' }],
        }),
      );
    }
    if (!url.endsWith('/chat/completions')) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: { message: 'not found: ' + url } }));
    }
    if (auth && auth !== 'Bearer test-key') {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ error: { message: 'bad key: ' + auth } }));
    }

    const payload = JSON.parse(body || '{}');
    const messages = payload.messages || [];
    // content 可能是字符串，也可能是多模态 parts 数组
    const textOf = (m) =>
      Array.isArray(m.content)
        ? m.content.filter((part) => part.type === 'text').map((part) => part.text).join(' ')
        : String(m.content ?? '');
    const imageCount = messages.reduce(
      (count, m) => count + (Array.isArray(m.content) ? m.content.filter((p) => p.type === 'image_url').length : 0),
      0,
    );
    const system = messages.filter((m) => m.role === 'system').map(textOf).join(' ');
    const user = messages.filter((m) => m.role === 'user').map(textOf).join(' ');
    const isGenerate = system.includes('演示文稿内容策划');
    const styleMatch = system.match(/本次风格：([^—-]+?)\s*——/);
    const styleLabel = styleMatch ? styleMatch[1].trim() : '(none)';

    console.log(
      'REQ model=%s stream=%s auth=%s generate=%s style=%s len=%d',
      payload.model,
      payload.stream,
      auth || '(none)',
      isGenerate,
      styleLabel,
      user.length,
    );

    if (system.includes('演示文稿版式审校员')) {
      console.log('REFINE images=%d text=%s', imageCount, user.slice(0, 40));
      const indexMatch = user.match(/第 (\d+)\//);
      const index = indexMatch ? Number(indexMatch[1]) - 1 : 0;
      let patches = [];
      if (index === 0) {
        patches = [{ index, reason: '要点拥挤', bullets: ['改后要点一', '改后要点二'], contentType: 'T2' }];
      } else if (index === 1) {
        // T6 需要数字支撑，当前内容没有，应被服务端丢弃
        patches = [{ index, reason: '改成表格', contentType: 'T6' }];
      } else if (index === 2) {
        // columns-3 需要 3 条要点，当前只有 2 条，应被服务端丢弃
        patches = [{ index, reason: '加图形', graphic: 'columns-3' }];
      } else {
        patches = [{ index: 99, reason: '越界补丁' }];
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(
        JSON.stringify({
          id: 'chatcmpl-refine',
          model: payload.model,
          choices: [{ index: 0, message: { role: 'assistant', content: JSON.stringify(patches) }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 900, completion_tokens: 80, total_tokens: 980 },
        }),
      );
    }

    if (!isGenerate) {
      if (payload.stream) {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
        ['流式', '响应', '成功'].forEach((p) =>
          res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: p } }] })}\n\n`),
        );
        res.write('data: [DONE]\n\n');
        return res.end();
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(
        JSON.stringify({
          id: 'chatcmpl-fake',
          model: payload.model,
          choices: [{ index: 0, message: { role: 'assistant', content: '收到：' + user }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 7, completion_tokens: 5, total_tokens: 12 },
        }),
      );
    }

    let slides = PLAN_SLIDES;
    if (user.startsWith('当前页面结构')) {
      const sources = JSON.parse(user.split('\n')[1]);
      const ordered = user.includes('慢速') || user.includes('断流') ? sources : [...sources].reverse();
      slides = ordered.filter((source) => !source.preserveText || !user.includes('慢速')).flatMap((source) => {
        const slide = {
          sourceId: source.sourceId,
          title: `整理后的${source.title}`,
          bullets: [`${source.bullets[0]}，补充必要解释`, user.includes('42') ? '资料口径为42，建议持续跟踪' : '建议明确下一步行动'],
          contentType: 'T2', layout: 'two-col', emphasis: ['key', 'normal'],
        };
        return source.sourceId === 'source-a' && !user.includes('慢速') && !user.includes('断流')
          ? [slide, { ...slide, title: `${slide.title}（续）` }]
          : [slide];
      });
    }
    else if (user.includes('DENSE')) slides = DENSE_SLIDES;
    else if (user.includes('MONOTYPE'))
      slides = Array.from({ length: 6 }, (_, i) => ({
        title: `重复版式 ${i + 1}`,
        bullets: ['同一类型', '同一版式', '用来触发丰富度告警'],
        contentType: 'T2',
        layout: 'list',
      }));
    else if (user.includes('REFTEST'))
      slides = [
        {
          title: user.includes('检索片段') ? '含检索结果' : user.includes('参考资料') ? '含参考资料' : '缺参考资料',
          bullets: ['检查参考资料是否拼进 prompt'],
          contentType: 'T2',
        },
      ];
    else if (user.includes('DIVERSE'))
      slides = Array.from({ length: 6 }, (_, i) => ({
        title: `并列要点 ${i + 1}`,
        bullets: ['第一条要点内容', '第二条要点内容', '第三条要点内容'],
        contentType: 'T2',
      }));
    else if (user.includes('CARDS'))
      slides = [{ title: '卡片版式', bullets: ['甲', '乙', '丙', '丁'], contentType: 'T2', layout: 'cards' }];
    else if (user.includes('EMPHASIS'))
      slides = [
        {
          title: '层级演示',
          bullets: ['关键结论要放大', '背景信息可以弱化', '普通要点保持常规'],
          contentType: 'T2',
          emphasis: ['key', 'muted', 'normal'],
        },
      ];
    else if (user.includes('GRAPHICPROMPT'))
      slides = [
        {
          title: system.includes('steps-4') && system.includes('kpi-cards') ? '含图形清单' : '缺图形清单',
          bullets: ['提示词检查'],
          contentType: 'T2',
        },
      ];
    else if (user.includes('GRAPHIC'))
      slides = [
        { title: '三步流程', bullets: ['识别', '整理', '排版'], contentType: 'T4', graphic: 'steps-4' },
        { title: '两栏比较', bullets: ['旧方案', '新方案'], contentType: 'T3', graphic: 'vs-compare' },
        { title: '槽位不匹配', bullets: ['a', 'b', 'c', 'd', 'e'], contentType: 'T2', graphic: 'columns-3' },
        { title: '未实现图形', bullets: ['x', 'y', 'z'], contentType: 'T2', graphic: 'funnel-3' },
        { title: '未知图形', bullets: ['only'], contentType: 'T2', graphic: 'nope-xyz' },
      ];
    else if (user.includes('TYPEMISMATCH'))
      slides = [{ title: '数据对比页', bullets: ['增长很快', '市场广阔'], contentType: 'T3' }];
    else if (user.includes('T7LONG'))
      slides = [
        {
          title: '金句页',
          bullets: [
            '这是一句相当长的所谓金句，长度明显超过四十个字，用来测试判据是否生效，应该被降级处理',
            '第二句同样不短，继续拉长整体字数以便越界',
          ],
          contentType: 'T7',
        },
      ];
    else if (user.includes('STRESS'))
      slides = [{ title: '含有}和]的标题', bullets: ['值里带 {"a":1} 和 [x] 的花括号'], contentType: 'T2' }];
    else if (user.includes('STYLEECHO')) slides = [{ title: styleLabel, bullets: ['回声测试'], contentType: 'T2' }];

    if (payload.stream) {
      if (user.includes('BADJSON')) {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
        sse(res, { choices: [{ delta: { content: '这不是 JSON' } }] });
        res.write('data: [DONE]\n\n');
        return res.end();
      }
      return sendJsonArrayAsStream(res, slides, 17, user.includes('慢速'), user.includes('断流'));
    }

    let content = JSON.stringify(slides);
    if (user.includes('FENCE')) content = '```json\n' + content + '\n```';
    if (user.includes('BADJSON')) content = '这不是 JSON，模型跑题了';
    if (user.includes('EMPTYSLIDES')) content = '[]';
    if (user.includes('WRONGTYPE')) content = JSON.stringify([{ title: 'x', bullets: ['y'], contentType: 'T99' }]);

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        id: 'chatcmpl-fake',
        model: payload.model,
        choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 7, completion_tokens: 5, total_tokens: 12 },
      }),
    );
  });
});

const port = Number(process.env.FAKE_PROVIDER_PORT ?? 18080);
server.listen(port, '127.0.0.1', () => console.log('fake provider on ' + port));
