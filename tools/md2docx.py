#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
md2docx.py — 将受控子集的 Markdown 转换为 .docx (OOXML)，仅使用 Python 标准库。

设计要点：
  * 所有 pPr / rPr / tblPr / tcPr / trPr 子元素严格按 ECMA-376 schema 顺序输出，
    否则 Word 会弹出「内容有问题需要修复」。
  * 表格宽度按内容长度加权分配，总和精确等于版心宽度。
  * 页脚含自动页码（PAGE 域）。

支持的 Markdown 子集：
  # / ## / ### / ####      标题
  - / * / +                无序列表（缩进分级）
  1. / 2)                  有序列表
  | a | b |                表格（第二行为 --- 分隔行）
  ``` ... ```              代码块
  > 引用                   引用块
  ---                      分隔线
  **粗体**  `行内代码`  *斜体*

用法:
  python md2docx.py input.md output.docx [标题] [作者]
"""

import re
import sys
import zipfile
from xml.sax.saxutils import escape, quoteattr

# ================================================================ 版面常量

PAGE_W, PAGE_H = 11906, 16838      # A4 纵向 (twips)
MARGIN_TB, MARGIN_LR = 1134, 1021  # 上下 2.0cm / 左右 1.8cm
CONTENT_W = PAGE_W - 2 * MARGIN_LR

FONT_CN = "微软雅黑"
FONT_MONO = "Consolas"

C_H1, C_H2, C_H3, C_H4 = "1F3864", "2E5C8A", "33475B", "44546A"
C_BODY = "262626"
C_CODE_BG, C_QUOTE_BG = "F2F4F7", "EEF4FB"
C_TBL_HDR, C_TBL_ALT = "DCE6F1", "F7F9FC"
C_RULE = "B8C4D9"

# ================================================================ Schema 顺序

PPR_ORDER = [
    "pStyle", "keepNext", "keepLines", "pageBreakBefore", "framePr",
    "widowControl", "numPr", "suppressLineNumbers", "pBdr", "shd", "tabs",
    "suppressAutoHyphens", "kinsoku", "wordWrap", "overflowPunct",
    "topLinePunct", "autoSpaceDE", "autoSpaceDN", "bidi", "adjustRightInd",
    "snapToGrid", "spacing", "ind", "contextualSpacing", "mirrorIndents",
    "suppressOverlap", "jc", "textDirection", "textAlignment",
    "textboxTightWrap", "outlineLvl", "divId", "cnfStyle", "rPr", "sectPr",
]

RPR_ORDER = [
    "rStyle", "rFonts", "b", "bCs", "i", "iCs", "caps", "smallCaps", "strike",
    "dstrike", "outline", "shadow", "emboss", "imprint", "noProof",
    "snapToGrid", "vanish", "webHidden", "color", "spacing", "w", "kern",
    "position", "sz", "szCs", "highlight", "u", "effect", "bdr", "shd",
    "fitText", "vertAlign", "rtl", "cs", "em", "lang", "eastAsianLayout",
    "specVanish", "oMath",
]

TBLPR_ORDER = [
    "tblStyle", "tblpPr", "tblOverlap", "bidiVisual", "tblStyleRowBandSize",
    "tblStyleColBandSize", "tblW", "jc", "tblCellSpacing", "tblInd",
    "tblBorders", "shd", "tblLayout", "tblCellMar", "tblLook", "tblCaption",
    "tblDescription",
]

TCPR_ORDER = [
    "cnfStyle", "tcW", "gridSpan", "hMerge", "vMerge", "tcBorders", "shd",
    "noWrap", "tcMar", "textDirection", "tcFitText", "vAlign", "hideMark",
]

TRPR_ORDER = [
    "cnfStyle", "divId", "gridBefore", "gridAfter", "wBefore", "wAfter",
    "cantSplit", "trHeight", "tblHeader", "tblCellSpacing", "jc", "hidden",
]

SECTPR_ORDER = [
    "headerReference", "footerReference", "footnotePr", "endnotePr", "type",
    "pgSz", "pgMar", "paperSrc", "pgBorders", "lnNumType", "pgNumType",
    "cols", "formProt", "vAlign", "noEndnote", "titlePg", "textDirection",
    "bidi", "rtlGutter", "docGrid", "printerSettings",
]

STYLE_ORDER = [
    "name", "aliases", "basedOn", "next", "link", "autoRedefine", "hidden",
    "uiPriority", "semiHidden", "unhideWhenUsed", "qFormat", "locked",
    "personal", "personalCompose", "personalReply", "rsid", "pPr", "rPr",
]


def emit(order, items):
    """按 schema 顺序输出 XML 片段。items: {tag: xml}"""
    known = [t for t in order if t in items]
    extra = [t for t in items if t not in order]
    return "".join(items[t] for t in known + extra)


def esc(t):
    return escape(t)


def qs(s):
    """返回不带外层引号的属性值转义结果。"""
    v = quoteattr(s)
    return v[1:-1]


# ================================================================ 行内 / 运行块


def run(text, *, bold=False, italic=False, mono=False, size=None,
        color=None, font=None):
    if text == "":
        return ""
    f = font or (FONT_MONO if mono else FONT_CN)
    rpr = {
        "rFonts": '<w:rFonts w:ascii="%s" w:hAnsi="%s" w:eastAsia="%s" w:cs="%s"/>'
                  % (qs(f), qs(f), qs(f), qs(f)),
    }
    if bold:
        rpr["b"] = "<w:b/>"
        rpr["bCs"] = "<w:bCs/>"
    if italic:
        rpr["i"] = "<w:i/>"
        rpr["iCs"] = "<w:iCs/>"
    if color:
        rpr["color"] = '<w:color w:val="%s"/>' % color
    if size:
        rpr["sz"] = '<w:sz w:val="%d"/><w:szCs w:val="%d"/>' % (size * 2, size * 2)
    if mono:
        rpr["shd"] = '<w:shd w:val="clear" w:color="auto" w:fill="%s"/>' % C_CODE_BG
    return ('<w:r><w:rPr>%s</w:rPr><w:t xml:space="preserve">%s</w:t></w:r>'
            % (emit(RPR_ORDER, rpr), esc(text)))


INLINE_RE = re.compile(r"(\*\*.+?\*\*|`[^`]+`|(?<![\w*])\*[^*\n]+?\*(?![\w*]))")


def inline(text, *, bold=False, size=None, color=None):
    out = []
    for part in INLINE_RE.split(text):
        if not part:
            continue
        if part.startswith("**") and part.endswith("**") and len(part) > 4:
            out.append(run(part[2:-2], bold=True, size=size, color=color))
        elif part.startswith("`") and part.endswith("`") and len(part) > 2:
            out.append(run(part[1:-1], mono=True,
                           size=(size or 10.5) - 1.5, bold=bold))
        elif part.startswith("*") and part.endswith("*") and len(part) > 2:
            out.append(run(part[1:-1], italic=True, size=size,
                           color=color, bold=bold))
        else:
            out.append(run(part, bold=bold, size=size, color=color))
    return "".join(out) if out else run("", size=size)


def para(runs_xml, *, style=None, ind_left=0, ind_hang=0, spacing_before=0,
         spacing_after=120, line=300, shading=None, pborder=None, jc="both"):
    ppr = {}
    if style:
        ppr["pStyle"] = '<w:pStyle w:val="%s"/>' % style
    if pborder:
        ppr["pBdr"] = pborder
    if shading:
        ppr["shd"] = '<w:shd w:val="clear" w:color="auto" w:fill="%s"/>' % shading
    ppr["spacing"] = ('<w:spacing w:before="%d" w:after="%d" w:line="%d" '
                      'w:lineRule="auto"/>' % (spacing_before, spacing_after, line))
    if ind_left or ind_hang:
        ppr["ind"] = '<w:ind w:left="%d" w:hanging="%d"/>' % (ind_left, ind_hang)
    if jc:
        ppr["jc"] = '<w:jc w:val="%s"/>' % jc
    return "<w:p><w:pPr>%s</w:pPr>%s</w:p>" % (emit(PPR_ORDER, ppr), runs_xml)


def empty_para(pts=60):
    return ('<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="%d" '
            'w:lineRule="exact"/></w:pPr></w:p>' % pts)


# ================================================================ 列表


BULLETS = ["\u2022", "\u25e6", "\u25aa"]   # • ◦ ▪


def _lvl_xml(lvl, fmt, text, indent):
    return (
        '<w:lvl w:ilvl="%d">'
        '<w:start w:val="1"/>'
        '<w:numFmt w:val="%s"/>'
        '<w:lvlText w:val="%s"/>'
        '<w:lvlJc w:val="left"/>'
        '<w:pPr><w:ind w:left="%d" w:hanging="360"/></w:pPr>'
        '<w:rPr><w:rFonts w:ascii="Segoe UI Symbol" w:hAnsi="Segoe UI Symbol" '
        'w:eastAsia="%s"/><w:color w:val="%s"/></w:rPr>'
        '</w:lvl>' % (lvl, fmt, qs(text), indent, FONT_CN, C_H2)
    )


def numbering_xml():
    def abstract(aid, lvls):
        return ('<w:abstractNum w:abstractNumId="%d">'
                '<w:multiLevelType w:val="hybridMultilevel"/>%s</w:abstractNum>'
                % (aid, "".join(lvls)))

    bul = [_lvl_xml(i, "bullet", BULLETS[i % 3], 420 + i * 420) for i in range(3)]
    num = [_lvl_xml(i, "decimal", "%%%d." % (i + 1), 420 + i * 420) for i in range(3)]

    return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
            + abstract(0, bul) + abstract(1, num)
            + '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>'
              '<w:num w:numId="2"><w:abstractNumId w:val="1"/></w:num>'
            '</w:numbering>')


def list_para(runs_xml, num_id, ilvl):
    left = 420 + ilvl * 420
    ppr = {
        "pStyle": '<w:pStyle w:val="ListParagraph"/>',
        "numPr": '<w:numPr><w:ilvl w:val="%d"/><w:numId w:val="%d"/></w:numPr>'
                 % (ilvl, num_id),
        "spacing": '<w:spacing w:before="30" w:after="30" w:line="288" w:lineRule="auto"/>',
        "ind": '<w:ind w:left="%d" w:hanging="360"/>' % left,
        "jc": '<w:jc w:val="both"/>',
    }
    return "<w:p><w:pPr>%s</w:pPr>%s</w:p>" % (emit(PPR_ORDER, ppr), runs_xml)


# ================================================================ 表格

TB_HDR = ('<w:tblBorders>'
          '<w:top w:val="single" w:sz="6" w:color="%s"/>'
          '<w:left w:val="single" w:sz="6" w:color="%s"/>'
          '<w:bottom w:val="single" w:sz="6" w:color="%s"/>'
          '<w:right w:val="single" w:sz="6" w:color="%s"/>'
          '<w:insideH w:val="single" w:sz="2" w:color="%s"/>'
          '<w:insideV w:val="single" w:sz="2" w:color="%s"/>'
          '</w:tblBorders>' % ((C_RULE,) * 6))


def table_xml(rows):
    ncol = max(len(r) for r in rows)
    rows = [r + [""] * (ncol - len(r)) for r in rows]

    weights = []
    for c in range(ncol):
        ln = max((len(rows[r][c]) for r in range(len(rows))), default=1)
        weights.append(max(4.0, min(float(ln), 46.0)) ** 1.15)
    total = sum(weights)
    widths = [int(CONTENT_W * w / total) for w in weights]
    widths[-1] += CONTENT_W - sum(widths)

    tblpr = {
        "tblW": '<w:tblW w:w="%d" w:type="dxa"/>' % CONTENT_W,
        "tblBorders": TB_HDR,
        "tblLayout": '<w:tblLayout w:type="fixed"/>',
        "tblCellMar": ('<w:tblCellMar>'
                       '<w:top w:w="60" w:type="dxa"/><w:left w:w="102" w:type="dxa"/>'
                       '<w:bottom w:w="60" w:type="dxa"/><w:right w:w="102" w:type="dxa"/>'
                       '</w:tblCellMar>'),
    }

    out = ['<w:tbl><w:tblPr>%s</w:tblPr>' % emit(TBLPR_ORDER, tblpr),
           '<w:tblGrid>%s</w:tblGrid>'
           % "".join('<w:gridCol w:w="%d"/>' % w for w in widths)]

    for ri, row in enumerate(rows):
        is_hdr = (ri == 0)
        trpr = {"cantSplit": "<w:cantSplit/>"}
        if is_hdr:
            trpr["tblHeader"] = "<w:tblHeader/>"
        out.append('<w:tr><w:trPr>%s</w:trPr>' % emit(TRPR_ORDER, trpr))
        for ci, cell in enumerate(row):
            fill = C_TBL_HDR if is_hdr else (C_TBL_ALT if ri % 2 == 0 else None)
            tcpr = {"tcW": '<w:tcW w:w="%d" w:type="dxa"/>' % widths[ci]}
            if fill:
                tcpr["shd"] = '<w:shd w:val="clear" w:color="auto" w:fill="%s"/>' % fill
            tcpr["vAlign"] = '<w:vAlign w:val="center"/>'
            body = para(inline(cell, bold=is_hdr, size=9,
                               color=(C_H1 if is_hdr else None)),
                        spacing_before=24, spacing_after=24, line=264, jc="left")
            out.append('<w:tc><w:tcPr>%s</w:tcPr>%s</w:tc>'
                       % (emit(TCPR_ORDER, tcpr), body))
        out.append("</w:tr>")
    out.append("</w:tbl>")
    out.append(empty_para(80))
    return "".join(out)


# ================================================================ 块级解析

RE_H = re.compile(r"^(#{1,6})\s+(.*)$")
RE_UL = re.compile(r"^(\s*)[-*+]\s+(.*)$")
RE_OL = re.compile(r"^(\s*)(\d+)[.)]\s+(.*)$")
RE_TBL = re.compile(r"^\s*\|.*\|\s*$")
RE_SEP = re.compile(r"^\s*\|?[\s:|-]+\|[\s:|-]*$")
RE_RULE = re.compile(r"^\s*(-{3,}|\*{3,}|_{3,})\s*$")

H_STYLE = {1: ("Heading1", 22, C_H1), 2: ("Heading2", 15, C_H2),
           3: ("Heading3", 12.5, C_H3), 4: ("Heading4", 11, C_H4),
           5: ("Heading5", 10.5, C_H4), 6: ("Heading6", 10.5, C_H4)}


def is_table_sep(line):
    return bool(RE_SEP.match(line)) and "-" in line


def split_row(line):
    s = line.strip()
    if s.startswith("|"):
        s = s[1:]
    if s.endswith("|"):
        s = s[:-1]
    return [c.strip() for c in s.split("|")]


def convert(md):
    lines = md.split("\n")
    blocks = []
    i, n = 0, len(lines)

    while i < n:
        line = lines[i]
        stripped = line.strip()

        # ---- 代码块
        if stripped.startswith("```"):
            i += 1
            buf = []
            while i < n and not lines[i].strip().startswith("```"):
                buf.append(lines[i])
                i += 1
            i += 1
            for cl in buf:
                blocks.append(
                    '<w:p><w:pPr>'
                    '<w:pStyle w:val="CodeBlock"/>'
                    '<w:shd w:val="clear" w:color="auto" w:fill="%s"/>'
                    '<w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>'
                    '<w:ind w:left="170" w:right="170"/>'
                    '<w:jc w:val="left"/>'
                    '</w:pPr>%s</w:p>' % (C_CODE_BG, run(cl if cl else " ",
                                                         mono=True, size=8.5)))
            continue

        if stripped == "":
            i += 1
            continue

        # ---- 分隔线
        if RE_RULE.match(line):
            blocks.append(para(
                "", spacing_before=60, spacing_after=140, line=120, jc=None,
                pborder='<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" '
                        'w:color="%s"/></w:pBdr>' % C_RULE))
            i += 1
            continue

        # ---- 表格
        if RE_TBL.match(line) and i + 1 < n and is_table_sep(lines[i + 1]):
            rows = [split_row(line)]
            i += 2
            while i < n and RE_TBL.match(lines[i]):
                rows.append(split_row(lines[i]))
                i += 1
            blocks.append(table_xml(rows))
            continue

        # ---- 标题
        m = RE_H.match(line)
        if m:
            lvl = len(m.group(1))
            style, size, color = H_STYLE[lvl]
            txt = m.group(2).strip()
            ppr = {"pStyle": '<w:pStyle w:val="%s"/>' % style,
                   "keepNext": "<w:keepNext/>"}
            if lvl == 1:
                ppr["pBdr"] = ('<w:pBdr><w:bottom w:val="single" w:sz="8" '
                               'w:space="4" w:color="%s"/></w:pBdr>' % C_H2)
            ppr["spacing"] = ('<w:spacing w:before="%d" w:after="%d" w:line="264" '
                              'w:lineRule="auto"/>'
                              % (320 if lvl <= 2 else 240,
                                 140 if lvl <= 2 else 100))
            ppr["jc"] = '<w:jc w:val="left"/>'
            blocks.append('<w:p><w:pPr>%s</w:pPr>%s</w:p>'
                          % (emit(PPR_ORDER, ppr),
                             inline(txt, bold=True, size=size, color=color)))
            i += 1
            continue

        # ---- 引用
        if stripped.startswith(">"):
            buf = []
            while i < n and lines[i].strip().startswith(">"):
                buf.append(lines[i].strip()[1:].strip())
                i += 1
            body = " ".join(x for x in buf if x)
            ppr = {"pStyle": '<w:pStyle w:val="Quote"/>',
                   "pBdr": ('<w:pBdr><w:left w:val="single" w:sz="18" '
                            'w:space="8" w:color="%s"/></w:pBdr>' % C_H2),
                   "spacing": ('<w:spacing w:before="160" w:after="160" '
                               'w:line="288" w:lineRule="auto"/>'),
                   "ind": '<w:ind w:left="284" w:right="170"/>',
                   "jc": '<w:jc w:val="left"/>'}
            blocks.append('<w:p><w:pPr>%s</w:pPr>%s</w:p>'
                          % (emit(PPR_ORDER, ppr),
                             inline(body, size=11, color=C_H1)))
            continue

        # ---- 无序列表
        m = RE_UL.match(line)
        if m:
            blocks.append(list_para(inline(m.group(2).strip()), 1,
                                    min(len(m.group(1)) // 2, 2)))
            i += 1
            continue

        # ---- 有序列表
        m = RE_OL.match(line)
        if m:
            blocks.append(list_para(inline(m.group(3).strip()), 2,
                                    min(len(m.group(1)) // 3, 2)))
            i += 1
            continue

        # ---- 普通段落
        blocks.append(para(inline(stripped)))
        i += 1

    sectpr = {
        "footerReference": '<w:footerReference w:type="default" r:id="rId3"/>',
        "pgSz": '<w:pgSz w:w="%d" w:h="%d"/>' % (PAGE_W, PAGE_H),
        "pgMar": ('<w:pgMar w:top="%d" w:right="%d" w:bottom="%d" w:left="%d" '
                  'w:header="851" w:footer="992" w:gutter="0"/>'
                  % (MARGIN_TB, MARGIN_LR, MARGIN_TB, MARGIN_LR)),
        "cols": '<w:cols w:space="425"/>',
        "docGrid": '<w:docGrid w:linePitch="312"/>',
    }

    return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<w:document '
            'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
            'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
            '<w:body>%s<w:sectPr>%s</w:sectPr></w:body></w:document>'
            % ("".join(blocks), emit(SECTPR_ORDER, sectpr)))


# ================================================================ styles.xml


def styles_xml():
    def st(sid, name, *, size, bold=False, color=None, before=0, after=120,
           line=300, outline=None, based="Normal", keepnext=False,
           italic=False, border=None):
        ppr = {}
        if keepnext:
            ppr["keepNext"] = "<w:keepNext/>"
        if border:
            ppr["pBdr"] = border
        ppr["spacing"] = ('<w:spacing w:before="%d" w:after="%d" w:line="%d" '
                          'w:lineRule="auto"/>' % (before, after, line))
        if outline is not None:
            ppr["outlineLvl"] = '<w:outlineLvl w:val="%d"/>' % outline

        rpr = {"rFonts": '<w:rFonts w:ascii="%s" w:hAnsi="%s" w:eastAsia="%s"/>'
                         % (FONT_CN, FONT_CN, FONT_CN)}
        if bold:
            rpr["b"] = "<w:b/><w:bCs/>"
        if italic:
            rpr["i"] = "<w:i/>"
        if color:
            rpr["color"] = '<w:color w:val="%s"/>' % color
        rpr["sz"] = '<w:sz w:val="%d"/><w:szCs w:val="%d"/>' % (size * 2, size * 2)

        body = {
            "name": '<w:name w:val="%s"/>' % name,
            "basedOn": '<w:basedOn w:val="%s"/>' % based,
            "qFormat": "<w:qFormat/>",
            "pPr": "<w:pPr>%s</w:pPr>" % emit(PPR_ORDER, ppr),
            "rPr": "<w:rPr>%s</w:rPr>" % emit(RPR_ORDER, rpr),
        }
        return ('<w:style w:type="paragraph" w:styleId="%s">%s</w:style>'
                % (sid, emit(STYLE_ORDER, body)))

    h1_border = ('<w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" '
                 'w:color="%s"/></w:pBdr>' % C_H2)

    parts = [
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">',
        '<w:docDefaults><w:rPrDefault><w:rPr>'
        '<w:rFonts w:ascii="%s" w:hAnsi="%s" w:eastAsia="%s" w:cs="%s"/>'
        '<w:color w:val="%s"/><w:sz w:val="21"/><w:szCs w:val="21"/>'
        '</w:rPr></w:rPrDefault><w:pPrDefault><w:pPr>'
        '<w:spacing w:before="0" w:after="120" w:line="300" w:lineRule="auto"/>'
        '<w:jc w:val="both"/></w:pPr></w:pPrDefault></w:docDefaults>'
        % (FONT_CN, FONT_CN, FONT_CN, FONT_CN, C_BODY),
        '<w:style w:type="paragraph" w:default="1" w:styleId="Normal">'
        '<w:name w:val="Normal"/><w:qFormat/></w:style>',
        st("Heading1", "heading 1", size=22, bold=True, color=C_H1, before=360,
           after=160, line=264, outline=0, keepnext=True, border=h1_border),
        st("Heading2", "heading 2", size=15, bold=True, color=C_H2, before=320,
           after=120, line=264, outline=1, keepnext=True),
        st("Heading3", "heading 3", size=12.5, bold=True, color=C_H3, before=260,
           after=100, line=264, outline=2, keepnext=True),
        st("Heading4", "heading 4", size=11, bold=True, color=C_H4, before=220,
           after=90, line=264, outline=3, keepnext=True),
        st("ListParagraph", "List Paragraph", size=10.5, before=30, after=30, line=288),
        st("Quote", "Quote", size=11, color=C_H1, before=160, after=160, line=288),
        st("CodeBlock", "Code Block", size=8.5, before=0, after=0, line=240),
        '<w:style w:type="character" w:styleId="CodeChar">'
        '<w:name w:val="Code Char"/><w:rPr>'
        '<w:rFonts w:ascii="%s" w:hAnsi="%s"/>'
        '<w:shd w:val="clear" w:color="auto" w:fill="%s"/></w:rPr></w:style>'
        % (FONT_MONO, FONT_MONO, C_CODE_BG),
        '</w:styles>',
    ]
    return "".join(parts)


# ================================================================ 页脚（自动页码）

FOOTER_XML = (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
    '<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
    '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>'
    '<w:jc w:val="center"/></w:pPr>'
    + run("第 ", size=8.5, color="808080")
    + '<w:r><w:rPr><w:rFonts w:ascii="%s" w:hAnsi="%s" w:eastAsia="%s"/>'
      '<w:color w:val="808080"/><w:sz w:val="17"/></w:rPr>'
      '<w:fldChar w:fldCharType="begin"/></w:r>' % (FONT_CN, FONT_CN, FONT_CN)
    + '<w:r><w:rPr><w:rFonts w:ascii="%s" w:hAnsi="%s" w:eastAsia="%s"/>'
      '<w:color w:val="808080"/><w:sz w:val="17"/></w:rPr>'
      '<w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>'
      % (FONT_CN, FONT_CN, FONT_CN)
    + '<w:r><w:rPr><w:rFonts w:ascii="%s" w:hAnsi="%s" w:eastAsia="%s"/>'
      '<w:color w:val="808080"/><w:sz w:val="17"/></w:rPr>'
      '<w:fldChar w:fldCharType="separate"/></w:r>' % (FONT_CN, FONT_CN, FONT_CN)
    + run("1", size=8.5, color="808080")
    + '<w:r><w:rPr><w:rFonts w:ascii="%s" w:hAnsi="%s" w:eastAsia="%s"/>'
      '<w:color w:val="808080"/><w:sz w:val="17"/></w:rPr>'
      '<w:fldChar w:fldCharType="end"/></w:r>' % (FONT_CN, FONT_CN, FONT_CN)
    + run(" 页", size=8.5, color="808080")
    + '</w:p></w:ftr>'
)

# ================================================================ 包结构

CONTENT_TYPES = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>
<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
<Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
</Types>"""

ROOT_RELS = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>"""

DOC_RELS = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>
<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>
</Relationships>"""


def core_xml(title, author):
    return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<cp:coreProperties '
            'xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" '
            'xmlns:dc="http://purl.org/dc/elements/1.1/" '
            'xmlns:dcterms="http://purl.org/dc/terms/" '
            'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
            '<dc:title>%s</dc:title><dc:creator>%s</dc:creator>'
            '<cp:lastModifiedBy>%s</cp:lastModifiedBy><cp:revision>2</cp:revision>'
            '<dcterms:created xsi:type="dcterms:W3CDTF">2026-09-12T06:11:18Z</dcterms:created>'
            '<dcterms:modified xsi:type="dcterms:W3CDTF">2026-09-12T06:11:18Z</dcterms:modified>'
            '</cp:coreProperties>' % (esc(title), esc(author), esc(author)))


APP_XML = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
           '<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" '
           'xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">'
           '<Application>md2docx</Application><AppVersion>2.0</AppVersion>'
           '</Properties>')


def build(md_path, out_path, title, author):
    with open(md_path, "r", encoding="utf-8") as f:
        md = f.read()
    document = convert(md)

    with zipfile.ZipFile(out_path, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", CONTENT_TYPES)
        z.writestr("_rels/.rels", ROOT_RELS)
        z.writestr("word/document.xml", document)
        z.writestr("word/styles.xml", styles_xml())
        z.writestr("word/numbering.xml", numbering_xml())
        z.writestr("word/footer1.xml", FOOTER_XML)
        z.writestr("word/_rels/document.xml.rels", DOC_RELS)
        z.writestr("docProps/core.xml", core_xml(title, author))
        z.writestr("docProps/app.xml", APP_XML)
    return len(document)


if __name__ == "__main__":
    if len(sys.argv) < 3:
        print("usage: python md2docx.py input.md output.docx [title] [author]")
        sys.exit(2)
    t = sys.argv[3] if len(sys.argv) > 3 else "文档"
    a = sys.argv[4] if len(sys.argv) > 4 else "Unknown"
    size = build(sys.argv[1], sys.argv[2], t, a)
    print("OK -> %s (document.xml %d bytes)" % (sys.argv[2], size))
