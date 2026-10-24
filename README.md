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

仓库中没有 `.env.example`，以下键名从代码中读取（`backend/` 与 `frontend/src/`）：

后端：

- `DATABASE_URL` — Postgres 连接串，Drizzle 使用
- `PORT` — 服务端监听端口（`backend/config/constants.ts`）
- `NODE_ENV`
- `OMNIFLOW_API_BASE_URL`、`OMNIFLOW_API_KEY` — 上游模型服务端点与密钥（`backend/services/aiService.ts`），键名属上游接口，未随产品更名
- `LLM_MODEL_NAME`
- `KNOWLEDGE_BASE_CONFIG`

前端（构建时注入）：

- `VITE_API_URL` — 后端地址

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

本仓库的构建与运行**未经验证**，上面的命令取自 `package.json` 的 scripts 与代码中的实际引用，不代表已成功跑通。
