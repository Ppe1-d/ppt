# 风格与主题参考来源

本文件记录 `shared/lib/themes.ts`（主题库）与 `shared/lib/styles.ts`（内容风格）的来源、提取方式和边界。

## 原则

- **不把第三方样式文件引入仓库**。只读取其公开的 CSS/SCSS，提取颜色值，再按本项目的主题结构（7 个色槽 + 字体）重新组装。这样避免许可证与署名问题。
- 提取过程可复现：颜色值均可用下面列出的原始 URL 核对。
- 派生色明确标注，不冒充原始值。

## 来源

| 来源 | 版本 / 路径 | 用途 |
| --- | --- | --- |
| [hakimel/reveal.js](https://github.com/hakimel/reveal.js)（MIT） | `5.1.0` → `dist/theme/{night,dracula,moon,solarized,league,beige,serif,sky}.css` | 8 套主题的 `--r-background-color` / `--r-main-color` / `--r-heading-color` / `--r-link-color` |
| [marp-team/marp-core](https://github.com/marp-team/marp-core)（MIT） | `main` → `themes/{gaia,uncover}.scss` | 2 套主题的主色与配色变量（`$color-primary`、`$color-light`、`$color-dark`） |
| [slidevjs/themes](https://github.com/slidevjs/themes)（MIT） | `main` → `packages/theme-*/styles/index.ts` | 版式命名参考（事实：其主题按「intro / section / bullets / quote / statement / fact」等版面切分），用于校验本项目 `T1..T9` 与 `layout` 的覆盖度 |
| [bytedance/deer-flow](https://github.com/bytedance/deer-flow) `skills/public/ppt-generation/SKILL.md` | `main` | 视觉风格分类（glassmorphism / dark-premium / editorial / minimal-swiss / keynote 等 8 类）与其 `style_guidelines` 四要素（配色、字体、图像、版式）；作为内容风格设计的参照，未直接复制 |

说明：这些库的 CSS 以 CSS 变量形式暴露主题色，因此抽取是机械的；字体未沿用（英文 Web 字体在中文幻灯片上会破坏排版），统一回国标中文字体栈。

## 提取规则

对每套来源主题：

- `primary` ← 源 `--r-link-color`（或 marp `$color-primary`）
- `secondary` ← 源 `--r-heading-color`
- `background` ← 源 `--r-background-color` / `$color-light`
- `text` ← 源 `--r-main-color` / `$color-dark`
- `surface` ← 深色底：background 与白混合 10%；浅色底：直接取 `#FFFFFF`
- `textMuted` ← text 与 background 按 40% 混合
- `accent` ← **派生色**：primary 与白（深底）或黑（浅底）混合 35% / 30%，同色系明暗变体

其中 `surface`、`textMuted`、`accent` 是计算值，不是来源文件里的原始色，核对时以 `primary` / `secondary` / `background` / `text` 四项为准。

**例外修正**：`solar-paper` 的 `text` 取自 solarized 的 base00 `#657B83`，在 `#FDF6E3` 底上实测对比度仅 4.13:1，低于 WCAG AA 的 4.5:1，因此改用 base01 `#586E75`（4.99:1）。这是对来源值的偏离，记录在此以便核对。

## 主题清单

| id | 名称 | scene | 来源主题 |
| --- | --- | --- | --- |
| `business-flow` | 商务流光 | business | 原有 |
| `creative-minimal` | 创意极简 | creative | 原有 |
| `academic-green` | 学术青翺 | academic | 原有 |
| `tech-dark` | 深空科技 | business | 原有 |
| `warm-sunrise` | 暖阳提案 | business | 原有 |
| `minimal-mono` | 黑白极简 | minimal | 原有 |
| `night-amber` | 暗夜琥珀 | business | reveal.js `night` |
| `dracula-violet` | 紫夜霓虹 | creative | reveal.js `dracula` |
| `moon-indigo` | 月夜靛蓝 | academic | reveal.js `moon` |
| `solar-paper` | 日光纸感 | academic | reveal.js `solarized` |
| `league-neon` | 深灰霓虹 | creative | reveal.js `league` |
| `beige-classic` | 米色经典 | minimal | reveal.js `beige` |
| `serif-ink` | 衬线纸墨 | academic | reveal.js `serif`（标题字体用宋体栈） |
| `sky-azure` | 天青蔚蓝 | minimal | reveal.js `sky` |
| `gaia-blue` | 盖亚蓝黄 | business | marp-core `gaia` |
| `uncover-slate` | 暗岩青 | business | marp-core `uncover` |

共 16 套，覆盖 business / academic / creative / minimal 四个场景。

## 内容风格

`shared/lib/styles.ts` 定义 10 种内容风格（页数区间、每页条数、单条字数上限、语气、结构、类型偏好）。前后端共用同一份，不再各写一遍。视觉侧的对应关系通过 `defaultThemeId` 给出推荐，但不会自动切换用户已选主题。

## 未采用的做法

- 没有抓取 PPT 模板站（如各类「PPT 模板下载」站）的图形素材：版权不明，且多数是位图，与本项目基于 HTML 渲染 + pptxgenjs 导出的管线不兼容。
- 没有沿用 reveal/marp 的 web 字体：中文排版会失真。
