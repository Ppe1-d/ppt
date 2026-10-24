import { TYPE_META } from '../../shared/lib/slideRules';
import { graphicsForPrompt } from '../../shared/lib/graphics';
import type { ChatMessage } from './client';
import type { SlideStyle } from '../../shared/lib/styles';

export interface PromptOptions {
  outlineText: string;
  /** 用户手填的参考资料：数据、案例、链接摘要等 */
  references?: string;
  style: SlideStyle;
  maxSlides?: number;
  aspect?: string;
}

export function buildSlidePrompt({ outlineText, style, maxSlides, aspect, references }: PromptOptions): ChatMessage[] {
  const typeList = Object.entries(TYPE_META)
    .map(([code, meta]) => `${code}=${meta.name}`)
    .join('、');

  const [minPages, maxPages] = style.pageRange;
  const pageCap = Math.min(maxSlides ?? maxPages, maxPages);
  const [minBullets, maxBullets] = style.bulletRange;

  const system = `你是演示文稿内容策划，负责把用户的大纲整理成可直接排版的页面内容。

输出格式（严格遵守）：
- 只输出一个 JSON 数组，第一个字符是 "["，最后一个字符是 "]"；不要解释文字，不要 markdown 代码块
- 数组每个元素的字段为：{"title":"页面标题","bullets":["要点一","要点二"],"emphasis":["key","normal"],"contentType":"T2","layout":"list"}
- emphasis 与 bullets 等长，取值 key（需要强调，最多 2 条）、normal、muted（背景信息、可弱化）；整页要有层级，不要全部 normal
- 按页面顺序逐个输出，一个页面对象写完整后再写下一个，页面对象内部不要插入注释

contentType 取值：${typeList}
layout 取值：center（居中大字）、list（单栏列表）、two-col（双栏）、visual（图文并排）、cards（卡片网格）、numbered（编号清单）、sidebar（侧栏强调）、stat-left（左大数字右要点）、timeline-v（纵向时间线）、statement（一句主张 + 支撑小字）
graphic 可选，取值与槽位：${graphicsForPrompt()}
- graphic 只在页面确实适合图解时填写，要点数必须落在该图形后面的槽位区间内，否则不要写这个字段
- 封面、金句、纯文字结论页不要填 graphic

本次风格：${style.label} —— ${style.description}
- 语气：${style.tone}
- 结构：${style.structure}
- 页数：${minPages} 到 ${pageCap} 页
- 每页要点：${minBullets} 到 ${maxBullets} 条，每条不超过 ${style.bulletMaxChars} 字
- 优先类型：${style.preferTypes.join('、')}；尽量避免：${style.avoidTypes.join('、')}
${aspect ? `- 版式比例：${aspect}\n` : ''}
版面必须多样，不要每页一个样：
- 连续两页不要用同一个 contentType，也不要连续两页用同一个 layout
- T2 要点列表不超过总页数的三分之一，其余页面请用能体现内容关系的类型
- 有明确时间先后用 timeline-v，有一个压倒性数字用 stat-left，需要一句主张压场用 statement，想要侧栏强调用 sidebar
- 同一页要点超过 4 条时用 two-col 或 cards，2 到 3 条短句用 center，需要配图或示意时用 visual，顺序罗列用 list，强调先后或序号时用 numbered

类型与内容必须匹配，不匹配请改用 T2：
- T3 数据对比、T9 图表趋势、T6 表格：页面里必须写出具体数字（没有数字就换类型，不要硬凑）
- T4 流程/时间线：必须是步骤或按时间推进，要点里要出现顺序词
- T7 引用/金句：只用于一句话观点，要点不超过 2 条
- T1 封面/章节：要点不超过 3 条，只用于开篇或章节分隔

其他要求：
- 若提供了参考资料，其中的数字、名称、口径优先于你自己的判断；没写进资料的数字不要编
- 同一页要点要有字号层级：至少标 1 条 key 或 muted，不要整页同一字号
- 保留大纲中的数字与专有名词，不要编造未出现的统计口径
- 页面之间不要重复内容
- 输出语言与大纲一致`;

  const referenceBlock = references?.trim()
    ? `\n\n参考资料（优先采用其中的数字与说法，不要编造未出现的口径）：\n${references.trim().slice(0, 6000)}`
    : '';

  return [
    { role: 'system', content: system },
    { role: 'user', content: `大纲：\n${outlineText}${referenceBlock}` },
  ];
}
