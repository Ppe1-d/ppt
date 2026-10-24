# 变更记录

版本号规则：主版本.次版本.修订号。前端设置弹窗里会显示当前版本。

## 1.4.1

修复与补强。

- 登录页消息看不到：`Toaster` 之前只在 `AppShell` 内，登录失败的错误提示无处显示，表现为「点登录没反应」。现已挂到应用根节点，并在登录页增加内联错误文本。
- Vite dev 增加 `/api` 代理，5173 端口不再依赖 `VITE_API_URL`；之前请求打到前端会拿到 HTML，前端误判为请求失败。
- 管理员模板页支持**批量导入 JSON**（单个对象或数组），逐个回执成功/失败。
- 二轮视觉复核增加 `maxPages`（默认 12），超出部分不送审并返回 `skippedPages`。
- 新增两个真浏览器检查脚本：`scripts/check-frontend-boot.mjs`（截图判断是否白屏）、`scripts/check-login-flow.mjs`（CDP 驱动注册→登录→工作台，使用临时数据目录）。

## 1.4.0

多账号与服务端模板库。

- 账号体系：注册/登录（bcrypt + JWT），首个账号自动成为管理员；登录态存 localStorage。
- 项目按账号隔离：项目接口全部需要登录，只能访问自己的项目。
- 管理员后台 `#/admin/templates`：上传主题模板（7 个色槽 + 字体）、启用/停用/删除，带配色预览。
- 用户端登录后拉取启用中的主题模板并注册进主题库。
- 修复 `backend/routes/projects.ts` 的 2 个既有类型错误，`npm run typecheck` 现在全绿。

## 1.3.0

去掉「必须有数据库」的启动阻塞。

- 项目持久化默认改为本地文件：`backend/data/projects.json`，原子写 + 串行队列；`DATABASE_URL` 变为可选，设置后才走 Postgres。
- 仓储抽象：`backend/repositories/types.ts` 定义接口，文件与 Postgres 两种实现并存，路由不感知。
- 项目的 `sources`（检索来源）随项目保存与读取。
- 二轮视觉复核页数上限仍待补（当前按截图数量全量送审）。

## 1.2.0

产品名统一为「智能PPT设计助手」，定位从「本地规则排版」升级为「多模型内容生成 + 本地确定性渲染」。

### 生成链路

- 多供应商网关：OpenAI、DeepSeek、Moonshot、智谱、通义、Gemini、Ollama，统一走 OpenAI Chat Completions 协议，用户自带密钥，后端只转发。
- 逐页流式生成：`/api/ai/generate/stream` 用花括号配对做增量解析，凑齐一页渲染一页，不再整段等待。
- 类型-内容一致性校正：`T3`/`T9`/`T6` 需含数字，`T4` 需流程词，`T7` 需 ≤2 条且 ≤40 字，不满足降级为 `T2` 并记录原因。
- 参考资料来源：大纲面板可手填资料，拼进 prompt 并约束「不编造未出现的口径」。
- 联网检索：Tavily / Serper / Brave / 博查，按大纲标题检索并并入参考资料；设置里有开关、Key 输入与「测试检索」，检索失败不阻断生成。

### 视觉与排版

- 版式扩到 10 种：新增卡片网格、编号清单、侧栏强调、左大数字、纵向时间线、主张页；模型未指定时自动轮换。
- 字号分级：每条要点标注 `key` / `normal` / `muted`，倍率 1.24 / 1.0 / 0.84。
- 字体层级：主题支持独立标题字体栈，宋体、楷体、黑体混排；强调要点使用标题字体。
- 主题 16 套：配色取自 reveal.js 5.1.0 与 marp-core 公开主题，来源见 `docs/style-references.md`。
- 内容风格 10 种：页数区间、篇幅、语气、结构、类型偏好一并约束。
- 图形库：10 种图形登记、8 种实现渲染，预览与导出共用几何规格。
- 自动放大：内容偏少时按档位放大字号并垂直居中，减少半页空白。

### 动效

- 演示模式 7 种转场：淡入、上浮、推进、缩放、模糊、旋转消失、左右分开飞走；旧页保留做退场。
- 导出注入 `<p:transition>`：支持 fade/push/wipe/split/cover/zoom/flip，按演示模式的选择做近似映射。

### 二轮视觉复核

- 生成后把每页渲染成 JPEG 回传视觉模型，返回补丁（要点/类型/版式/图形/强调级别），服务端逐字段校验后应用。
- 供应商带视觉能力标记；无视觉能力时返回 `skipped`，前端静默保留初版。

### 质量保障

- 接口契约测试 81 条（`scripts/verify-ai/verify.sh`，假供应商驱动，零额度）。
- 图形几何自检 8 种（`scripts/check-graphic-geom.ts`）。
- 版式覆盖自检 10 种（`scripts/check-layout-coverage.ts`）。
- 转场配置自检与导出注入自检（`scripts/check-slide-transitions.ts`、`scripts/check-pptx-transition.ts`）。

### 已知限制

- 真实平台端点与模型输出未逐一核对；浏览器交互与 PowerPoint 播放未实测。
- `npm run typecheck` 在 `backend/routes/projects.ts` 仍有 2 个既有的 zod 类型推断错误。

## 1.0.0

仓库初始状态：大纲解析、规则排版、主题切换、PPTX 导出。AI 相关代码为上游模板残留，未被任何路由调用。
