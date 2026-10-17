import type { ContentTypeCode, ParseResult, Slide } from '../types/api';
import { computeDensity, newId } from './slideRules';

type StyleKey = 'md1' | 'cn1' | 'md2' | 'cn2' | 'ar1' | 'md3' | 'ar2';
const STYLE_ORDER: StyleKey[] = ['md1', 'cn1', 'md2', 'cn2', 'ar1', 'md3', 'ar2'];
const CN = '一二三四五六七八九十百';
const END_PUNCT = /[。.！？!?;；,，:：]$/;

interface Line {
  indent: number;
  kind: StyleKey | 'bullet' | 'plain';
  text: string;
}

interface Draft {
  title: string;
  bullets: string[];
  kind: 'cover' | 'section' | 'page';
  structConf: number;
  evidence: string;
}

function detectLine(raw: string): Line {
  const indent = raw.length - raw.replace(/^[ \u3000]+/, '').length;
  const s = raw.trim();
  let m: RegExpMatchArray | null;
  if ((m = s.match(/^(#{1,3})\s+(.+)$/))) return { indent, kind: `md${m[1].length}` as StyleKey, text: m[2].trim() };
  if ((m = s.match(new RegExp(`^第[${CN}\\d]+[章部分篇节]\\s*[:：、.]?\\s*(.*)$`)))) return { indent, kind: 'cn1', text: (m[1] || s).trim() };
  if ((m = s.match(new RegExp(`^[${CN}]+[、.．]\\s*(.+)$`)))) return { indent, kind: 'cn1', text: m[1].trim() };
  if ((m = s.match(new RegExp(`^[（(][${CN}]+[）)]\\s*(.+)$`)))) return { indent, kind: 'cn2', text: m[1].trim() };
  if ((m = s.match(/^\d+(?:\.\d+)+[.、．)]?\s+(.+)$/))) return { indent, kind: 'ar2', text: m[1].trim() };
  if ((m = s.match(/^\d+[、．)）]\s*(.+)$/)) || (m = s.match(/^\d+\.(?!\d)\s*(.+)$/))) return { indent, kind: 'ar1', text: m[1].trim() };
  if ((m = s.match(/^[•·●○▪■\-*+]\s*(.+)$/))) return { indent, kind: 'bullet', text: m[1].trim() };
  return { indent, kind: 'plain', text: s };
}

const NUM_RE = /\d+(?:[.,]\d+)?/g;
const CMP_RE = /增长|下降|对比|环比|同比|提升|减少|高于|低于|相比|超过|翻倍|vs/gi;
const TIME_RE = /月度|年度|季度|趋势|逐年|走势|同比|环比|20\d{2}\s*年|Q[1-4]/gi;
const PROC_RE = new RegExp(`首先|其次|然后|最后|接着|阶段|步骤|流程|第[${CN}\\d]+[步阶期]|时间线|里程碑|→|->|Q[1-4]`, 'g');

export interface Classification {
  primary: ContentTypeCode;
  alternatives: ContentTypeCode[];
  confidence: number;
  evidence: string;
}

const EVIDENCE: Record<ContentTypeCode, string> = {
  T1: '短标题且无要点',
  T2: '多个并列要点',
  T3: '检测到数字与比较表述',
  T4: '检测到时序/阶段类词语',
  T5: '检测到图片/示意图引用',
  T6: '检测到表格相关特征',
  T7: '单句引用形态',
  T8: '标题含总结/行动项关键词',
  T9: '检测到指标与时间维度',
};

export function classifyContent(title: string, bullets: string[]): Classification {
  const text = [title, ...bullets].join('\n');
  const nums = (text.match(NUM_RE) || []).length;
  const cmp = (text.match(CMP_RE) || []).length > 0;
  const time = (text.match(TIME_RE) || []).length > 0;
  const procHits = (text.match(PROC_RE) || []).length;
  const score: Record<ContentTypeCode, number> = { T1: 0, T2: bullets.length >= 2 ? 0.55 : 0.4, T3: 0, T4: 0, T5: 0, T6: 0, T7: 0, T8: 0, T9: 0 };
  score.T3 = nums >= 2 && cmp ? 0.85 : nums >= 2 ? 0.5 : cmp ? 0.4 : 0;
  score.T9 = time && nums >= 1 ? 0.65 : time ? 0.4 : 0;
  if (score.T3 >= 0.8) score.T9 = Math.max(score.T9, 0.45);
  score.T4 = procHits >= 2 ? 0.8 : procHits === 1 ? 0.55 : 0;
  if (/如下图|示意图|图片|配图|截图|图示|照片|架构图|\.(png|jpg)/i.test(text)) score.T5 = 0.8;
  if (/表格|\t|\|[^|]+\|/.test(text)) score.T6 = 0.8;
  const quoteSrc = bullets[0] || title;
  if (bullets.length <= 1 && /^["“「『'‘].{2,60}["”」』'’]$/.test(quoteSrc)) score.T7 = 0.8;
  if (/总结|结论|下一步|TODO|行动项|展望|Next|致谢|谢谢/i.test(title)) score.T8 = 0.85;
  else if (/总结|结论|下一步|TODO|行动项/i.test(bullets.join(' '))) score.T8 = 0.6;
  if (bullets.length === 0 && title.length <= 20 && Math.max(...Object.values(score)) < 0.6) score.T1 = 0.6;
  const ranked = (Object.keys(score) as ContentTypeCode[]).sort((a, b) => score[b] - score[a]);
  let primary = ranked[0];
  let confidence = score[primary];
  let evidence = EVIDENCE[primary];
  if (confidence < 0.5 && primary !== 'T1') {
    primary = 'T2';
    evidence = '类型信号较弱，使用最安全的要点列表版式，建议确认';
    confidence = Math.min(confidence || 0.4, 0.45);
  }
  const alternatives = ranked.filter((t) => t !== primary && score[t] >= 0.35).slice(0, 3);
  if (primary !== 'T2' && !alternatives.includes('T2')) alternatives.push('T2');
  return { primary, alternatives, confidence, evidence };
}

function splitParagraphs(text: string): Draft[] {
  const chunks = text
    .split(/\n\s*\n/)
    .map((c) => c.split('\n').map((l) => l.trim()).filter(Boolean))
    .filter((c) => c.length > 0);
  const drafts: Draft[] = [];
  const evidence = '无编号与缩进，按空行/段落推断结构';
  if (chunks.length <= 1) {
    const lines = chunks[0] || [];
    for (let i = 0; i < lines.length; i += 4) {
      drafts.push({ title: `要点 ${Math.floor(i / 4) + 1}`, bullets: lines.slice(i, i + 4), kind: 'page', structConf: 0.4, evidence });
    }
    return drafts;
  }
  for (const c of chunks) {
    const first = c[0];
    if (c.length > 1 && first.length <= 30 && !END_PUNCT.test(first)) {
      drafts.push({ title: first, bullets: c.slice(1), kind: 'page', structConf: 0.5, evidence });
    } else {
      const title = first.length > 18 ? `${first.slice(0, 18)}…` : first;
      drafts.push({ title, bullets: c, kind: 'page', structConf: 0.45, evidence });
    }
  }
  return drafts;
}

function buildDrafts(lines: Line[], text: string): { drafts: Draft[]; paragraphMode: boolean } {
  const present = STYLE_ORDER.filter((k) => lines.some((l) => l.kind === k));
  const hasBullets = lines.some((l) => l.kind === 'bullet');
  const hasIndent = lines.some((l) => l.indent > 0);
  if (present.length === 0 && !hasBullets && !hasIndent) {
    return { drafts: splitParagraphs(text), paragraphMode: true };
  }
  const roleOf = (k: StyleKey): 'section' | 'page' | 'bullet' => {
    if (present.length === 1) return 'page';
    const level = present.indexOf(k) + 1;
    return level === 1 ? 'section' : level === 2 ? 'page' : 'bullet';
  };
  const drafts: Draft[] = [];
  let current: Draft | null = null;
  const styled = present.length > 0;
  lines.forEach((l, i) => {
    if (l.kind !== 'plain' && l.kind !== 'bullet') {
      const role = roleOf(l.kind);
      if (role === 'bullet') {
        if (current) {
          current.bullets.push(l.text);
        } else {
          current = { title: l.text, bullets: [], kind: 'page', structConf: 0.8, evidence: '显式编号' };
          drafts.push(current);
        }
        return;
      }
      current = {
        title: l.text,
        bullets: [],
        kind: role,
        structConf: 0.92,
        evidence: role === 'section' ? '一级编号/标题 → 章节页' : '二级编号/标题 → 内容页',
      };
      drafts.push(current);
      return;
    }
    if (l.kind === 'bullet' || styled) {
      if (current) {
        current.bullets.push(l.text);
        return;
      }
      const isDocTitle = i === 0 && styled && l.kind === 'plain' && l.text.length <= 40 && !END_PUNCT.test(l.text);
      current = isDocTitle
        ? { title: l.text, bullets: [], kind: 'cover', structConf: 0.85, evidence: '文档首行短标题 → 封面' }
        : { title: l.text, bullets: [], kind: 'page', structConf: 0.6, evidence: '位于编号之前的内容' };
      drafts.push(current);
      return;
    }
    // indent mode: unindented plain lines open a page, indented lines are bullets
    if (l.indent === 0 && (!current || !END_PUNCT.test(l.text))) {
      current = { title: l.text, bullets: [], kind: 'page', structConf: 0.7, evidence: '依据缩进层级推断' };
      drafts.push(current);
    } else if (current) {
      current.bullets.push(l.text);
    }
  });
  return { drafts, paragraphMode: false };
}

export function parseOutline(rawText: string): ParseResult {
  const normalized = rawText.replace(/\r/g, '').replace(/\t/g, '  ');
  const lines: Line[] = [];
  for (const raw of normalized.split('\n')) {
    if (!raw.trim()) continue;
    lines.push(detectLine(raw.replace(/\s+$/, '')));
  }
  const { drafts, paragraphMode } = buildDrafts(lines, normalized);
  const warnings: string[] = [];
  const slides: Slide[] = drafts.map((d, idx) => {
    const density = computeDensity(d.title, d.bullets);
    if (d.kind !== 'page') {
      return {
        id: newId(),
        title: d.title,
        bullets: d.bullets,
        contentType: 'T1' as ContentTypeCode,
        alternatives: ['T2' as ContentTypeCode],
        confidence: Math.round(d.structConf * 100) / 100,
        evidence: d.evidence,
        density,
        layout: null,
        edited: false,
      };
    }
    const c = classifyContent(d.title, d.bullets);
    let confidence = d.structConf * 0.6 + c.confidence * 0.4;
    if (paragraphMode) confidence = Math.min(confidence, 0.55);
    if (d.bullets.length > 7) {
      warnings.push(`第 ${idx + 1} 页「${d.title}」要点过多（${d.bullets.length} 条），建议拆分为两页`);
    }
    return {
      id: newId(),
      title: d.title,
      bullets: d.bullets,
      contentType: c.primary,
      alternatives: c.alternatives,
      confidence: Math.round(confidence * 100) / 100,
      evidence: `${d.evidence}；${c.evidence}`,
      density,
      layout: null,
      edited: false,
    };
  });
  const compact = rawText.replace(/\s/g, '').length;
  if (paragraphMode && slides.length > 0) warnings.unshift('结构不明确，建议使用编号（如 一、1.）以提升识别准确度');
  if (compact > 0 && compact < 50) warnings.unshift('内容较少，建议补充要点');
  if (slides.length > 50) warnings.unshift('大纲超过 50 页，建议分批生成');
  const low = slides.filter((s) => s.confidence < 0.6).length;
  if (low > 0 && !paragraphMode) warnings.push(`${low} 页置信度较低，请人工确认`);
  const avg = slides.length ? slides.reduce((sum, s) => sum + s.confidence, 0) / slides.length : 0;
  return {
    slides,
    meta: { provider: 'local-rule', confidenceAvg: Math.round(avg * 100) / 100, slideCount: slides.length, warnings },
  };
}
