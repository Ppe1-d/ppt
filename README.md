# 智能PPT设计助手

AI 演示文稿（PPT）生成应用，全栈 TypeScript。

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

- `DATABASE_URL` — Postgres 连接串，Drizzle 使用
- `PORT` — 服务端监听端口（`backend/config/constants.ts`）
- `NODE_ENV`
- `AI_DEFAULT_PROVIDER` — 省略 `provider` 时使用的供应商 id
- 各平台密钥：`OPENAI_API_KEY`、`DEEPSEEK_API_KEY`、`MOONSHOT_API_KEY`、`ZHIPU_API_KEY`、`DASHSCOPE_API_KEY`；Ollama 本地不需要
- 端点与模型覆盖（可选）：`<PREFIX>_BASE_URL`、`<PREFIX>_MODEL`，`<PREFIX>` 为密钥变量去掉 `_API_KEY`，如 `DEEPSEEK_BASE_URL`
- `OMNIFLOW_API_BASE_URL`、`OMNIFLOW_API_KEY`、`LLM_MODEL_NAME`、`KNOWLEDGE_BASE_CONFIG` — 旧上游网关配置，`backend/services/aiService.ts` 使用，该文件当前无任何调用方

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
npm run dev        # vite
```

其他脚本（根目录）：`npm run build`、`npm run typecheck`、`npm run lint`、`npm run db:push`（drizzle-kit push）。

数据库迁移位于 `backend/db/migrations/`。

## 部署

`vercel.json` 配置了两个 build：`backend/server.ts` 走 `@vercel/node`，`frontend` 走静态构建；`/api/*` 重写到后端，其余请求指向前端。

## 状态说明

前端「生成」目前是本地规则（拆分溢出页面、计算密度与对比度），**尚未调用 `/api/ai`**；AI 接入是下一步。

