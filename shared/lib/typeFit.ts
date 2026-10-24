import type { ContentTypeCode } from '../types/api';

const FLOW_WORDS = ['首先', '然后', '其次', '最后', '步骤', '阶段', '第一', '第二', '第三', '流程', '时间线', '→'];
const ACTION_WORDS = ['下一步', '计划', '建议', '行动', '安排', '落实', '推进', '待办', '里程碑', '负责人'];
const TREND_WORDS = ['增长', '下降', '提升', '下滑', '上升', '趋势', '同比', '环比', 'CAGR', '涨幅', '跌幅'];

function digitCount(text: string): number {
  return (text.match(/\d+(?:\.\d+)?/g) ?? []).length;
}

/**
 * 类型判据：声明的 contentType 是否被内容支撑。
 * 生成时用来降级不匹配的类型，视觉复核时用来拒绝模型给出的无效类型。
 */
export function fitsType(code: ContentTypeCode, slide: { title: string; bullets: string[] }): boolean {
  const text = slide.title + slide.bullets.join('');
  const numbers = digitCount(text);
  const totalChars = slide.bullets.reduce((sum, bullet) => sum + bullet.length, 0);

  switch (code) {
    case 'T1':
      return slide.bullets.length <= 3;
    case 'T3':
      return numbers >= 2;
    case 'T6':
      return numbers >= 2 || slide.bullets.filter((bullet) => /[｜|\t]/.test(bullet)).length >= 2;
    case 'T9':
      return numbers >= 1 && TREND_WORDS.some((word) => text.includes(word));
    case 'T4':
      return FLOW_WORDS.some((word) => text.includes(word));
    case 'T7':
      return slide.bullets.length <= 2 && totalChars <= 40;
    case 'T8':
      return ACTION_WORDS.some((word) => text.includes(word)) || slide.bullets.length <= 3;
    default:
      return slide.bullets.length >= 1;
  }
}
