# 智能PPT设计助手

AI 演示文稿（PPT）生成应用，全栈 TypeScript。当前版本 **1.4.1**，变更记录见 [CHANGELOG.md](CHANGELOG.md)。

## 目录结构

| 目录 | 内容 |
| --- | --- |
| `backend/` | Express 服务端入口 `server.ts`、路由、服务、Drizzle 数据库层 |
| `frontend/` | Vite + React + Tailwind 前端，UI 组件基于 Radix（shadcn 风格） |
| `shared/` | 前后端共用的 `lib` 与 `types` |
| `docs/` | PRD 文档（Markdown 与 docx 两个版本） |
| `tools/` | 文档工具：`md2docx.py`（Markdown 转 docx）、`validate_docx.py`（docx 校验） |

## 环境变量

见 `.env.example`。后端从环境变量读取：

- `DATABASE_URL` — **可选**。不设时项目保存到本地 `backend/data/projects.json`；设置后走 Postgres
- `DATA_DIR` — 可选，本地文件存储目录，默认 `backend/data`
- `PORT` — 服务端监听端口（`backend/config/constants.ts`）
- `NODE_ENV`
- `AI_DEFAULT_PROVIDER` — 省略 `provider` 时使用的供应商 id
- 各平台密钥：`OPENAI_API_KEY`、`DEEPSEEK_API_KEY`、`MOONSHOT_API_KEY`、`ZHIPU_API_KEY`、`DASHSCOPE_API_KEY`；Ollama 本地不需要
- 端点与模型覆盖（可选）：`<PREFIX>_BASE_URL`、`<PREFIX>_MODEL`，`<PREFIX>` 为密钥变量去掉 `_API_KEY`，如 `DEEPSEEK_BASE_URL`

前端（构建时注入）：

- `VITE_API_URL` — 后端地址

## AI 接口

所有平台统一按 OpenAI Chat Completions 协议调用，差异只在 baseURL、密钥变量和模型名。注册表在 `backend/ai/providers.ts`。

| 供应商 id | 平台 | 默认模型 | 密钥变量 |
| --- | --- | --- | --- |
| `openai` | OpenAI | `gpt-4o-mini` | `OPENAI_API_KEY` |
| `deepseek` | DeepSeek | `deepseek-chat` | `DEEPSEEK_API_KEY` |
| `moonshot` | Moonshot Kimi | `moonshot-v1-8k` | `MOONSHOT_API_KEY` |
| `zhipu` | 智谱 GLM | `glm-4-plus` | `ZHIPU_API_KEY` |
| `qwen` | 阿里通义 Qwen | `qwen-plus` | `DASHSCOPE_API_KEY` |
| `ollama` | Ollama 本地 | `qwen2.5:7b` | 无 |

### `GET /api/ai/providers`

列出供应商及是否已配置密钥，不返回密钥本身。

```bash
curl http://localhost:3000/api/ai/providers
```

### `POST /api/ai/chat`

两种传密钥的方式，任选其一：

- 请求体 `apiKey` 字段
- 请求头 `Authorization: Bearer <key>`

密钥由用户在前端自行填写、存在浏览器 localStorage，**后端只转发，不落盘、不写日志**。服务端环境变量里的密钥是可选默认值：没配也照样能用，用户自带密钥优先。

```bash
curl -X POST http://localhost:3000/api/ai/chat \
  -H 'Content-Type: application/json' \
  -d '{"provider":"deepseek","apiKey":"sk-xxx","messages":[{"role":"user","content":"用一个词回答"}]}'
```

返回 `{ success, data: { provider, model, content, finishReason, usage } }`。

`provider` 省略时取 `AI_DEFAULT_PROVIDER`，再退回到第一个已配置服务端密钥的供应商。`model` 省略时取该供应商的 `<PREFIX>_MODEL` 或内置默认模型。

`GET /api/ai/providers` 返回的 `configured` 只表示**服务端**是否配了密钥；为 `false` 时用户带自己的 key 依然可以调用。

带 `"stream": true` 时返回 SSE，每行 `data: {"delta":"..."}`，结束时 `data: [DONE]`，出错时 `data: {"error":"..."}`。

### `POST /api/ai/generate`

大纲转页面内容。prompt、输出 JSON 校验、字段补全、类型校正都在服务端（`backend/ai/generate.ts`、`backend/ai/prompt.ts`、`backend/ai/styles.ts`）。

```bash
curl -X POST http://localhost:3000/api/ai/generate \
  -H 'Content-Type: application/json' \
  -d '{"provider":"deepseek","apiKey":"sk-xxx","style":"business","outlineText":"一、市场背景\n1. 行业增长"}'
```

请求体：`outlineText`（必填）、`provider`、`model`、`apiKey`、`style`、`maxSlides`（上限 60）、`aspect`。密钥传法同上。

工作台同时传入当前 `slides`：以调整后的页面顺序、标题和要点为准，适度扩写、压缩和拆页，不恢复已删除内容。模型输出用 `sourceId` 对应输入页面；未生成的原页保留。手改文字由 `contentEdited` 标记，程序在生成和视觉复核时保留；旧项目缺省时沿用 `edited`。

参考资料 `references`、图形 `graphic`、文字强调 `emphasis` 随项目保存。中断和部分失败时保留已生成结果与未处理原页，并保存为草稿；保存失败自动重试最多两次，也可点击底部保存状态手动重试。

Postgres 部署升级需应用 `backend/db/migrations/1794000000000_add_project_references.sql`，或更新表结构以加入 `reference_text` 字段。本地文件存储可直接读取旧项目。

返回 `{ success, data: { slides, model, provider, style, warnings } }`。模型只需给出 `title` / `bullets` / `contentType` / `layout`，`id`、`density`、`confidence`、`evidence`、`alternatives`、`edited` 由服务端补全；`density` 用 `computeDensity` 计算。

**类型校正**：模型声明的 `contentType` 必须有内容支撑，否则降级为 `T2` 并把原类型记进 `alternatives`、写一条 `warnings`。判据在 `backend/ai/generate.ts` 的 `fitsType`：`T3`/`T9`/`T6` 需含数字，`T4` 需流程词，`T7` 需 ≤2 条且总计 ≤40 字，`T1` 需 ≤3 条。

失败时返回 5xx，`error.code` 为 `AI_OUTPUT_INVALID` 或 `AI_UPSTREAM_ERROR`。

### `POST /api/ai/generate/stream`

同样的入参，逐页返回 SSE：`{"type":"slide","index":0,"slide":{...}}`、`{"type":"warning","message":"..."}`、`{"type":"done","count":N,"model":"...","style":"..."}`，失败时 `{"type":"error","code":"...","message":"..."}`。

服务端用 `backend/ai/jsonStream.ts` 做增量解析：模型边写，服务端边按花括号配对切出完整页面对象，凑齐一页发一页，不依赖整段 JSON 结束。因此页面在浏览器里是陆续出现的。

### 内容风格

10 种预设，定义在 `shared/lib/styles.ts`（前后端共用同一份），前端在设置弹窗里选：

| id | 名称 | 页数 | 每页要点 | 推荐主题 |
| --- | --- | --- | --- | --- |
| `business` | 商务汇报 | 10-14 | 3-5 条 / ≤24 字 | 商务流光 |
| `report` | 工作总结 | 10-14 | 3-5 条 / ≤26 字 | 黑白极简 |
| `academic` | 学术汇报 | 8-12 | 2-4 条 / ≤30 字 | 日光纸感 |
| `creative` | 创意营销 | 6-10 | 1-3 条 / ≤16 字 | 创意极简 |
| `minimal` | 极简留白 | 8-12 | 2-3 条 / ≤14 字 | 黑白极简 |
| `keynote` | 发布会 | 6-9 | 1-3 条 / ≤18 字 | 深灰霓虹 |
| `tech` | 技术架构 | 8-12 | 3-4 条 / ≤26 字 | 暗岩青 |
| `proposal` | 客户提案 | 8-12 | 3-4 条 / ≤22 字 | 暖阳提案 |
| `lecture` | 教学授课 | 10-16 | 2-4 条 / ≤30 字 | 衬线纸墨 |
| `pitch` | 融资路演 | 6-10 | 2-3 条 / ≤18 字 | 暗夜琥珀 |

风格同时约束语气与结构（例如 `business` 要求结论先行、`academic` 要求区分事实与推论）。`defaultThemeId` 只是推荐，不会自动切换用户已选的主题。

### 主题库

16 套主题（`shared/lib/themes.ts`），按 business / academic / creative / minimal 四类场景分布。原有 6 套之外，另 10 套的配色从 reveal.js 5.1.0 与 marp-core 的公开主题 CSS 中提取，来源、提取规则与派生色说明见 [docs/style-references.md](docs/style-references.md)。全部 16 套的正文对比度均达到 WCAG AA。

### 字号与字体层级

同一页不再所有要点一个字号，`Slide.emphasis` 与 `bullets` 等长，取值：

| 级别 | 字号倍率 | 字重 | 字体 |
| --- | --- | --- | --- |
| `key` | 1.24 | 700 | 标题字体（宋体/楷体的主题会明显不同） |
| `normal` | 1.0 | 500 | 正文字体 |
| `muted` | 0.84 | 400 | 正文字体 + 弱化色 |

- 生成时由模型标注，prompt 要求「至少标 1 条 key 或 muted，不要整页同一字号」。
- 二轮复核的补丁也能改 `emphasis`，同样按 bullets 长度截断。
- 主题新增 `fonts.titleStack`：`academic-green`、`creative-minimal`、`solar-paper`、`moon-indigo`、`night-amber` 用宋体标题，`warm-sunrise`、`beige-classic`、`gaia-blue` 用楷体，其余黑体。
- 字号自适应补了「内容少就放大」：装得下时按 1.08/1.18/1.28/1.38 档放大到填充约 82% 高度，上限 3.9cqw，减少半页空白。

### 版式

10 种版式（`shared/lib/slideRules.ts` 的 `LAYOUT_IDS`），预览、导出、缩略图、prompt 四处必须同时实现，由 `scripts/check-layout-coverage.ts` 强制检查：

| id | 名称 | 适用 |
| --- | --- | --- |
| `center` | 居中大字 | 2-3 条短句、强调 |
| `list` | 单栏列表 | 常规要点 |
| `two-col` | 双栏 | 4 条以上要点 |
| `visual` | 图文并排 | 左文右示意 |
| `cards` | 卡片网格 | 4-6 条并列 |
| `numbered` | 编号清单 | 有先后顺序 |
| `sidebar` | 侧栏强调 | 结论型页 |
| `stat-left` | 左大数字 | 有一个压倒性数字 |
| `timeline-v` | 纵向时间线 | 时间推进、里程碑 |
| `statement` | 主张页 | 一句话观点 + 支撑小字 |

模型没指定版式时，`diversifyLayouts` 会在 `list/cards/numbered/two-col/sidebar/timeline-v` 之间轮换，相邻页不重复。

### 图形库

图形由代码绘制，不用第三方素材：预览走 HTML/SVG（`SlideGraphic.tsx`），导出走 pptxgenjs 原生形状（`pptxExport.ts` 的 `drawGraphic`），因此图形跟随主题变色、导出件里仍是矢量可编辑，也没有版权问题。

索引在 `shared/lib/graphics.ts`，共 10 条，其中 8 条已实现渲染：

| id | 图形 | 类别 | 槽位 | 已渲染 |
| --- | --- | --- | --- | --- |
| `columns-3` | 三栏并列 | 对比 | 3 | ✅ |
| `vs-compare` | 左右对比 | 对比 | 2 | ✅ |
| `steps-4` | 横向步骤 | 流程 | 3-4 | ✅ |
| `cycle-4` | 循环闭环 | 循环 | 4 | ✅ |
| `pyramid-3` | 三层金字塔 | 层级 | 3 | ✅ |
| `matrix-2x2` | 四象限 | 矩阵 | 4 | ✅ |
| `timeline-h` | 横向时间线 | 时间 | 3-6 | ✅ |
| `kpi-cards` | 指标卡 | 数据 | 2-4 | ✅ |
| `funnel-3` | 三层漏斗 | 流程 | 3 | ❌ 待实现 |
| `bar-simple` | 柱状对比 | 数据 | 3-5 | ❌ 待实现 |

模型输出可带 `graphic` 字段。服务端会校验：图形存在、已实现渲染、且该页要点数落在槽位区间内，三者不满足就丢弃该图形并记录一条 `warnings`；prompt 里只列已渲染的图形及其槽位。

### 动效

pptxgenjs 没有任何动效 API（`dist` 与 `types` 里搜 `transition`/`animation` 零命中），所以动效分两处：

**演示模式（网页）**：`frontend/src/lib/slideTransitions.ts` 定义 7 种转场，`styles/transitions.css` 提供关键帧。旧页先退场、新页同时进场（两层渲染），演示模式左上角可切换并记忆到 localStorage。

| id | 名称 | 退场 | 进场 |
| --- | --- | --- | --- |
| `fade` | 淡入淡出 | 淡出 | 淡入 |
| `rise` | 上浮入场 | 淡出 | 上移淡入 |
| `push` | 横向推进 | 左移淡出 | 从右推入 |
| `zoom` | 缩放聚焦 | 放大淡出 | 缩小淡入 |
| `blur` | 模糊过渡 | 模糊淡出 | 模糊淡入 |
| `rotate` | 旋转消失 | 旋转 + 缩小淡出 | 淡入 |
| `split` | 左右分开飞走 | 旧页裁成左右两半，分别向两侧旋转飞走 | 淡入 |

**导出 pptx**：`pptxTransitions.ts` 解包 → 往每页 `slideN.xml` 的 `</p:sld>` 前插 `<p:transition>` → 重打包，支持 `fade`/`push`/`wipe`/`split`/`cover`/`zoom`/`flip`。导出时采用演示模式当前选中的转场做近似映射（旋转→flip、左右飞走→split、上浮→cover）。

**不做**逐元素入场动画：那是 `<p:timing>`，结构复杂、写错容易让文件打不开。

### 参考资料

大纲面板下方有「参考资料（可选）」输入框，内容会拼进生成 prompt 的 user 段（上限 6000 字），并附带约束：

- 参考资料里的数字、名称、口径优先于模型自身判断
- 没写进资料的数字不要编

它只作用于第一轮生成，不进入二轮视觉复核的 prompt。

### 联网检索

设置里打开「生成前联网检索」并填对应搜索源的 Key，生成前会按大纲标题检索最多 3 条资料，拼进参考资料（带来源 URL），再交给模型。检索失败静默跳过，不影响生成。

| 源 | 端点 | 鉴权 | 免费额度（官网原文） | 申请 |
| --- | --- | --- | --- | --- |
| Tavily | `POST https://api.tavily.com/search` | 请求体 `api_key` | 1000 credits/月，无需信用卡；另有 keyless 模式（未接入） | [文档](https://docs.tavily.com/documentation/api-credits) |
| Serper | `POST https://google.serper.dev/search` | 头 `X-API-KEY` | 注册送 2500 次一次性；之后约 $1/1000 次 | [官网](https://serper.dev) |
| Brave | `GET https://api.search.brave.com/res/v1/web/search` | 头 `X-Subscription-Token` | 每月最多 $20 免费调用额度 | [官网](https://brave.com/search/api/) |
| 博查 Bocha | `POST https://api.bochaai.com/v1/web-search` | `Authorization: Bearer` | 按调用计费，中文覆盖好；额度以官网为准 | [文档](https://bocha-ai.feishu.cn/wiki/RWdvw557Li3IJekGeLkcDFa3n1f) |

接口：`GET /api/ai/search/providers`（含免费额度说明）、`POST /api/ai/search`（单次检索，设置里「测试检索」用）。生成请求可带 `search: { provider, apiKey, maxQueries }`，结果通过 `sources` 字段返回，流式模式下先发一条 `{"type":"sources"}` 事件。

### 二轮视觉复核

生成完成后，前端把每页渲染成 JPEG（`captureSlides.ts`，离屏 React 根 + html2canvas），POST 到 `/api/ai/refine`，由视觉模型逐页找版面问题，返回**补丁**而不是重写整页。

请求体：`provider`、`model`、`apiKey`、`slides`、`images: [{index, dataUrl}]`。返回 `{ skipped, reason?, patches, warnings, reviewed, durationMs }`。

- 供应商能力：`backend/ai/providers.ts` 里每家带 `vision` 标记。DeepSeek 文本模型为 `false`，此时接口返回 `skipped: true` 和原因，前端静默保留初版。
- 补丁校验：`contentType` 必须满足 `fitsType`，`graphic` 必须存在、已渲染且与要点数匹配，否则丢弃该字段并记一条 `warnings`。
- 失败静默：二轮任何异常都不影响已生成的页面。

### 前端

导航栏右上角齿轮打开「AI 生成设置」：选供应商、选内容风格、填模型（留空用默认）、填密钥（可选显示）、决定是否「记住密钥」，「测试连接」会发一句最小请求验证。

密钥按供应商分开存放，勾选「记住密钥」才写入 `localStorage`（`ppt.ai.settings`），否则只在 `sessionStorage`，关闭标签页即失效。

「生成完整设计稿」调用 `/api/ai/generate/stream`，页面逐页出现；中断按钮会 abort 请求并保留已生成的页面。已生成过一次后再点，会先弹确认框再覆盖。AI 失败时回退本地规则，页面不变。

## 启动

后端（根目录）：

```bash
npm install
npm run dev        # tsx watch backend/server.ts
```

前端：

```bash
cd frontend
npm install
npm run dev        # vite，/api 已代理到 3000，无需 VITE_API_URL
```

其他脚本（根目录）：`npm run build`、`npm run typecheck`、`npm run lint`、`npm run db:push`（drizzle-kit push）。

### 账号与权限

- 注册/登录走 `bcrypt` 哈希 + JWT（默认 7 天）。**第一个注册的账号自动成为管理员**，之后注册的都是普通用户。
- 账号存 `backend/data/users.json`，与项目数据同一套本地文件机制。
- 项目按账号隔离：`GET/POST/PUT/DELETE /api/projects*` 全部需要 `Authorization: Bearer <token>`，只能访问自己的项目。
- 权限：普通用户可登录、管理自己的项目、使用模板；管理员额外可进入 `/admin/templates` 上传主题模板。
- `JWT_SECRET` 不设时开发环境用内置值，生产环境缺失会直接报错。

### 主题模板管理（管理员）

`#/admin/templates` 提供图形化界面：填模板 id、名称、场景、7 个色槽、说明，提交后写入 `backend/data/themes.json`；列表支持启用/停用/删除。

- 用户端登录时会拉取 `GET /api/templates/themes`，只拿启用中的模板，注册进主题库后出现在主题面板。
- 停用的模板对普通用户不可见，管理员仍能看到并重新启用。
- 只支持**主题模板**（配色 + 字体）。版式模板必须配渲染代码，不接受上传。

### 演示材料

| 文件 | 用途 |
| --- | --- |
| [demo/templates-sample.json](demo/templates-sample.json) | 4 个主题模板，管理员页「批量导入」整段粘贴即可 |
| [docs/demo-script.md](docs/demo-script.md) | 约 10 分钟录屏脚本，含检查清单与备用话术 |
| [docs/demo-outline.md](docs/demo-outline.md) | 介绍本系统的演示大纲，可直接粘进大纲框生成 |

### 数据存储

默认**不需要数据库**：项目写到 `backend/data/projects.json`（账号 `users.json`、模板 `themes.json` 同目录）（已加入 `.gitignore`），写入用「临时文件 + rename」保证原子性，并用串行队列避免并发覆盖。

设置 `DATABASE_URL` 后才切换到 Postgres，此时需要 `npm run db:push` 建表，迁移在 `backend/db/migrations/`。两种实现共用 `backend/repositories/types.ts` 的接口，路由不感知差异。

项目里的 `sources`（联网检索来源）随项目一起保存。

## 部署

`vercel.json` 配置了两个 build：`backend/server.ts` 走 `@vercel/node`，`frontend` 走静态构建；`/api/*` 重写到后端，其余请求指向前端。

## 状态说明

AI 生成已接通：内容来自 `/api/ai/generate/stream`，生成后仍跑一遍本地规则（溢出页拆分、密度重算、对比度检查），失败时整体回退本地规则。

已验证：后端接口用本地假供应商跑了 111 项断言；后端类型检查与前端构建通过。当前生成与保存流程的浏览器验证结果见 [验证记录](docs/generation-workflow-check.md)。

回归方式：`bash scripts/verify-ai/verify.sh`（起一个本地假 OpenAI 兼容服务，不花钱，不需要真实密钥）。

待验证：主动中断与上游断流的浏览器检查；真实平台 API 和实际扩写质量；PowerPoint / WPS 中的播放效果。

