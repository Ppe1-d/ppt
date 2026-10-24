import { TYPE_META } from '../../shared/lib/slideRules';
import type { ChatMessage } from './client';

export function buildSlidePrompt(outlineText: string): ChatMessage[] {
  const typeList = Object.entries(TYPE_META)
    .map(([code, meta]) => `${code}=${meta.name}`)
    .join('、');

  const system = `你是演示文稿内容策划，负责把用户的大纲整理成可直接排版的页面内容。

只输出一个 JSON 数组，不要解释文字，不要 markdown 代码块，不要前后缀。数组每个元素形如：
{"title":"页面标题","bullets":["要点一","要点二"],"contentType":"T2"}

要求：
- contentType 只能取：${typeList}
- 每页 bullets 2-6 条，每条不超过 40 字，写成名词短语或完整短句，不要堆标点
- 第一页用 T1（封面/章节），最后一页用 T8（总结/行动项），中间按内容性质选 T2/T3/T4/T5/T6/T7/T9
- 页数控制在 4 到 16 之间，页面之间不要重复内容
- 保留大纲里的具体数字、专有名词，不要编造未出现的统计口径
- 输出语言与大纲一致`;

  return [
    { role: 'system', content: system },
    { role: 'user', content: `大纲：\n${outlineText}` },
  ];
}
