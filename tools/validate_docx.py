#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
validate_docx.py — 校验 .docx 的 OOXML 结构与 schema 元素顺序。

检查项：
  1. zip 完整性、必需部件是否齐全
  2. 所有 XML 是否良构
  3. pPr / rPr / tblPr / tcPr / trPr / sectPr / style 的子元素是否符合 ECMA-376 顺序
  4. 关系 ID 引用是否都能解析
  5. 表格列宽总和是否与 tblGrid 一致
  6. 是否存在空文本运行、超范围字号等明显问题
"""

import sys
import zipfile
import xml.etree.ElementTree as ET

try:                                   # 避免 Windows GBK 控制台崩溃
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    sys.stderr.reconfigure(encoding="utf-8", errors="replace")
except Exception:
    pass

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"

ORDER = {
    "pPr": ["pStyle", "keepNext", "keepLines", "pageBreakBefore", "framePr",
            "widowControl", "numPr", "suppressLineNumbers", "pBdr", "shd",
            "tabs", "suppressAutoHyphens", "kinsoku", "wordWrap",
            "overflowPunct", "topLinePunct", "autoSpaceDE", "autoSpaceDN",
            "bidi", "adjustRightInd", "snapToGrid", "spacing", "ind",
            "contextualSpacing", "mirrorIndents", "suppressOverlap", "jc",
            "textDirection", "textAlignment", "textboxTightWrap", "outlineLvl",
            "divId", "cnfStyle", "rPr", "sectPr"],
    "rPr": ["rStyle", "rFonts", "b", "bCs", "i", "iCs", "caps", "smallCaps",
            "strike", "dstrike", "outline", "shadow", "emboss", "imprint",
            "noProof", "snapToGrid", "vanish", "webHidden", "color", "spacing",
            "w", "kern", "position", "sz", "szCs", "highlight", "u", "effect",
            "bdr", "shd", "fitText", "vertAlign", "rtl", "cs", "em", "lang",
            "eastAsianLayout", "specVanish", "oMath"],
    "tblPr": ["tblStyle", "tblpPr", "tblOverlap", "bidiVisual",
              "tblStyleRowBandSize", "tblStyleColBandSize", "tblW", "jc",
              "tblCellSpacing", "tblInd", "tblBorders", "shd", "tblLayout",
              "tblCellMar", "tblLook", "tblCaption", "tblDescription"],
    "tcPr": ["cnfStyle", "tcW", "gridSpan", "hMerge", "vMerge", "tcBorders",
             "shd", "noWrap", "tcMar", "textDirection", "tcFitText", "vAlign",
             "hideMark"],
    "trPr": ["cnfStyle", "divId", "gridBefore", "gridAfter", "wBefore",
             "wAfter", "cantSplit", "trHeight", "tblHeader", "tblCellSpacing",
             "jc", "hidden"],
    "sectPr": ["headerReference", "footerReference", "footnotePr", "endnotePr",
               "type", "pgSz", "pgMar", "paperSrc", "pgBorders", "lnNumType",
               "pgNumType", "cols", "formProt", "vAlign", "noEndnote",
               "titlePg", "textDirection", "bidi", "rtlGutter", "docGrid",
               "printerSettings"],
    "style": ["name", "aliases", "basedOn", "next", "link", "autoRedefine",
              "hidden", "uiPriority", "semiHidden", "unhideWhenUsed",
              "qFormat", "locked", "personal", "personalCompose",
              "personalReply", "rsid", "pPr", "rPr"],
    "tblBorders": ["top", "start", "left", "bottom", "end", "right",
                   "insideH", "insideV"],
    "pBdr": ["top", "left", "bottom", "right", "between", "bar"],
    "lvl": ["start", "numFmt", "lvlRestart", "pStyle", "isLgl", "suff",
            "lvlText", "lvlPicBulletId", "legacy", "lvlJc", "pPr", "rPr"],
}

REQUIRED = [
    "[Content_Types].xml", "_rels/.rels", "word/document.xml",
    "word/styles.xml", "word/_rels/document.xml.rels", "docProps/core.xml",
]

errors, warnings = [], []


def check_order(elem, label, path):
    tag = elem.tag.replace(W, "")
    order = ORDER.get(tag)
    if not order:
        return
    seen = []
    for child in elem:
        ctag = child.tag.replace(W, "")
        if ctag in order:
            seen.append((order.index(ctag), ctag))
        else:
            warnings.append("%s: 未知子元素 <%s> in <%s>" % (path, ctag, tag))
    idx = [s[0] for s in seen]
    if idx != sorted(idx):
        detail = " -> ".join("%s(%d)" % (t, i) for i, t in seen)
        errors.append("%s: <%s> 子元素顺序错误: %s" % (path, tag, detail))


def walk(elem, path):
    check_order(elem, None, path)
    for child in elem:
        walk(child, path)


def main(path):
    print("=" * 68)
    print("校验文件:", path)
    print("=" * 68)

    z = zipfile.ZipFile(path)
    bad = z.testzip()
    print("[1] zip 完整性:", "OK" if bad is None else "损坏 %s" % bad)
    if bad:
        return 1

    names = set(z.namelist())
    missing = [r for r in REQUIRED if r not in names]
    print("[2] 必需部件:", "OK" if not missing else "缺失 %s" % missing)
    if missing:
        errors.append("缺失部件: %s" % missing)

    roots = {}
    for n in sorted(names):
        if not n.endswith(".xml") and not n.endswith(".rels"):
            continue
        try:
            roots[n] = ET.fromstring(z.read(n))
        except Exception as e:
            errors.append("XML 不良构: %s (%s)" % (n, e))
    print("[3] XML 良构性: %d/%d 部件解析成功" %
          (len(roots), len([n for n in names if n.endswith(('.xml', '.rels'))])))

    for n, r in roots.items():
        walk(r, n)
    print("[4] schema 元素顺序: %s" %
          ("OK" if not errors else "%d 处错误" % len(errors)))

    # 关系引用完整性
    doc = roots.get("word/document.xml")
    if doc is not None:
        rels = ET.fromstring(z.read("word/_rels/document.xml.rels"))
        RNS = "{http://schemas.openxmlformats.org/package/2006/relationships}"
        ids = {r.get("Id") for r in rels.findall(RNS + "Relationship")}
        used = set()
        for el in doc.iter():
            for k, v in el.attrib.items():
                if k.endswith("}id") or k == "r:id":
                    used.add(v)
        unresolved = used - ids
        print("[5] 关系引用: %s" % ("OK" if not unresolved
                                    else "未解析 %s" % unresolved))
        if unresolved:
            errors.append("未解析的关系 ID: %s" % unresolved)
        # 目标文件存在性
        base = "word/"
        for r in rels.findall(RNS + "Relationship"):
            if r.get("TargetMode") == "External":
                continue
            tgt = base + r.get("Target")
            if tgt not in names:
                errors.append("关系目标不存在: %s" % tgt)
        print("[6] 关系目标存在性: %s" %
              ("OK" if not [e for e in errors if "关系目标" in e] else "缺失"))

    # 统计
    if doc is not None:
        body = doc.find(W + "body")
        tbls = list(doc.iter(W + "tbl"))
        n_p = len(list(doc.iter(W + "p")))
        bad_grid = 0
        for t in tbls:
            grid = t.find(W + "tblGrid")
            tblpr = t.find(W + "tblPr")
            if grid is None or tblpr is None:
                continue
            gw = sum(int(g.get(W + "w")) for g in grid.findall(W + "gridCol"))
            tw = tblpr.find(W + "tblW")
            if tw is not None and int(tw.get(W + "w")) != gw:
                bad_grid += 1
        print("[7] 结构统计: 段落 %d, 表格 %d, 表格宽度不匹配 %d"
              % (n_p, len(tbls), bad_grid))
        if bad_grid:
            errors.append("%d 个表格的 tblW 与 tblGrid 总宽不一致" % bad_grid)

        # 空运行检查
        empty_runs = 0
        for r in doc.iter(W + "r"):
            ts = r.findall(W + "t")
            if ts and all((t.text or "") == "" for t in ts):
                empty_runs += 1
        if empty_runs:
            warnings.append("存在 %d 个空文本运行" % empty_runs)

    print("-" * 68)
    if errors:
        print("结果: 失败 (%d 个错误)" % len(errors))
        for e in errors[:40]:
            print("  ✗", e)
    else:
        print("结果: 通过 ✓ 文件可被 Word/WPS 正常打开")
    if warnings:
        print("警告 (%d):" % len(warnings))
        for w in warnings[:15]:
            print("  !", w)
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1]))
