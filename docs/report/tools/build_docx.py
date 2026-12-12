"""Build the CSDP report .docx from csdp-report.md (stdlib only).

Markup: '# ' H1, '## ' H2, '### ' H3, blank-line paragraphs, '- ' bullets, '1. ' numbered,
'| ' tables (preceded by 'TABLE: caption'), 'FIG: path | caption | width_cm', 'EQ: text',
'CODE: text', '@ACKNOWLEDGEMENTS', '@TOC'. Inline `code` becomes Courier New.
"""
import os, re, struct, sys, zipfile
from xml.sax.saxutils import escape

SRC, OUT = sys.argv[1], sys.argv[2]
BASE = os.path.dirname(os.path.abspath(SRC))
FONT = "Times New Roman"

TITLE = {
    "title": "Picky: Berry Picker Assistant",
    "course": "TIES4570 - Cognitive Service Development Project",
    "semester": "Autumn 2026",
    "team": "By Team Picky",
    "members": ["Mohammad Sayeem Sadat Hossain", "Rakibul Hasan Remon", "Md Salman Hossan Prottoy",
                "Hassan Haider Syed", "Syed Sabih Ahmed Zaidi", "Awais Amir", "Syed Ali Asmer"],
    "supervisor": "Supervised By Olena Kaikova, Ph.D.",
    "programme": "Master's Degree Programme in Artificial Intelligence",
    "uni": "University of Jyväskylä",
}


def img_size(path):
    with open(path, "rb") as f:
        data = f.read()
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        w, h = struct.unpack(">II", data[16:24])
        return w, h
    i = 2
    while i < len(data):
        if data[i] != 0xFF:
            i += 1
            continue
        marker = data[i + 1]
        seg = struct.unpack(">H", data[i + 2:i + 4])[0]
        if marker in (0xC0, 0xC1, 0xC2):
            h, w = struct.unpack(">HH", data[i + 5:i + 9])
            return w, h
        i += 2 + seg
    raise ValueError(path)


def runs(text, size=None, bold=False, italic=False):
    out = []
    parts = re.split(r"(`[^`]+`)", text)
    for p in parts:
        if not p:
            continue
        code = p.startswith("`") and p.endswith("`")
        t = p[1:-1] if code else p
        rpr = []
        font = "Courier New" if code else FONT
        rpr.append(f'<w:rFonts w:ascii="{font}" w:hAnsi="{font}" w:cs="{font}"/>')
        if bold:
            rpr.append("<w:b/>")
        if italic:
            rpr.append("<w:i/>")
        sz = size if size else None
        if code and not sz:
            sz = 22
        if sz:
            rpr.append(f'<w:sz w:val="{sz}"/><w:szCs w:val="{sz}"/>')
        out.append(f'<w:r><w:rPr>{"".join(rpr)}</w:rPr><w:t xml:space="preserve">{escape(t)}</w:t></w:r>')
    return "".join(out)


def para(text, style=None, align=None, size=None, bold=False, italic=False, extra_ppr="", page_break_before=False):
    ppr = []
    if style:
        ppr.append(f'<w:pStyle w:val="{style}"/>')
    if page_break_before:
        ppr.append("<w:pageBreakBefore/>")
    ppr.append(extra_ppr)
    if align:
        ppr.append(f'<w:jc w:val="{align}"/>')
    return f'<w:p><w:pPr>{"".join(ppr)}</w:pPr>{runs(text, size, bold, italic)}</w:p>'


class Doc:
    def __init__(self):
        self.body = []
        self.media = []
        self.rels = []
        self.nums = []  # (numId, abstractId)
        self.bm = 0
        self.headings = []

    def rel(self, target, type_):
        rid = f"rId{len(self.rels) + 10}"
        self.rels.append((rid, target, type_))
        return rid

    def heading(self, text, level):
        style = f"Heading{level}"
        self.bm += 1
        name = f"_Toc{self.bm:05d}"
        self.headings.append((level, text, name))
        self.body.append(
            f'<w:p><w:pPr><w:pStyle w:val="{style}"/></w:pPr>'
            f'<w:bookmarkStart w:id="{self.bm}" w:name="{name}"/>{runs(text)}<w:bookmarkEnd w:id="{self.bm}"/></w:p>')

    def image(self, path, caption, width_cm, caption_visible=True):
        full = os.path.normpath(os.path.join(BASE, path))
        w, h = img_size(full)
        ext = os.path.splitext(full)[1].lower().lstrip(".")
        ext = "jpeg" if ext == "jpg" else ext
        name = f"image{len(self.media) + 1}.{ext}"
        self.media.append((name, full))
        rid = self.rel(f"media/{name}", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image")
        cx = int(width_cm * 360000)
        cy = int(cx * h / w)
        max_cy = int(21 * 360000)
        if cy > max_cy:
            cy = max_cy
            cx = int(cy * w / h)
        n = len(self.media)
        drawing = (
            f'<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">'
            f'<wp:extent cx="{cx}" cy="{cy}"/><wp:docPr id="{n}" name="Picture {n}" descr="{escape(caption)}"/>'
            f'<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">'
            f'<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'
            f'<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture">'
            f'<pic:nvPicPr><pic:cNvPr id="{n}" name="{name}"/><pic:cNvPicPr/></pic:nvPicPr>'
            f'<pic:blipFill><a:blip r:embed="{rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'
            f'<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="{cx}" cy="{cy}"/></a:xfrm>'
            f'<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>'
            f'</a:graphicData></a:graphic></wp:inline></w:drawing></w:r>')
        self.body.append(f'<w:p><w:pPr><w:pStyle w:val="FigurePara"/><w:keepNext/><w:jc w:val="center"/></w:pPr>{drawing}</w:p>')
        if caption_visible:
            self.body.append(para(caption, style="Caption", align="center"))

    def table(self, rows, caption):
        if caption:
            self.body.append(para(caption, style="Caption", align="center", extra_ppr="<w:keepNext/>"))
        ncol = len(rows[0])
        grid = "".join('<w:gridCol w:w="%d"/>' % (9000 // ncol) for _ in range(ncol))
        out = ['<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="5000" w:type="pct"/>'
               '<w:tblBorders>' + "".join(
                   f'<w:{b} w:val="single" w:sz="4" w:space="0" w:color="808080"/>'
                   for b in ("top", "left", "bottom", "right", "insideH", "insideV")) +
               '</w:tblBorders><w:tblLayout w:type="autofit"/>'
               '<w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar>'
               f'</w:tblPr><w:tblGrid>{grid}</w:tblGrid>']
        for i, r in enumerate(rows):
            trpr = '<w:trPr><w:cantSplit/>' + ('<w:tblHeader/>' if i == 0 else '') + '</w:trPr>'
            cells = []
            for c in r:
                shade = '<w:shd w:val="clear" w:color="auto" w:fill="D9E2EC"/>' if i == 0 else ""
                cells.append(f'<w:tc><w:tcPr>{shade}</w:tcPr>'
                             f'{para(c.strip(), style="TableText", bold=(i == 0))}</w:tc>')
            out.append(f'<w:tr>{trpr}{"".join(cells)}</w:tr>')
        out.append("</w:tbl>")
        self.body.append("".join(out))
        self.body.append(para("", style="AfterTable"))

    def new_num(self, abstract):
        num_id = len(self.nums) + 1
        self.nums.append((num_id, abstract))
        return num_id

    def list_item(self, text, num_id):
        self.body.append(
            f'<w:p><w:pPr><w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="0"/>'
            f'<w:numId w:val="{num_id}"/></w:numPr></w:pPr>{runs(text)}</w:p>')


def build():
    d = Doc()
    lines = open(SRC, encoding="utf-8").read().split("\n")

    # Title page
    T = TITLE
    d.image("fig/jyu-logo.png", "University of Jyväskylä logo", 6, caption_visible=False)
    d.body.append(para("", style="TitlePara"))
    d.body.append(para(T["title"], align="center", size=40, bold=True, style="TitlePara"))
    d.body.append(para(T["course"], align="center", size=28, style="TitlePara"))
    d.body.append(para(T["semester"], align="center", size=26, style="TitlePara"))
    d.body.append(para("", style="TitlePara"))
    d.body.append(para(T["team"], align="center", size=26, bold=True, style="TitlePara"))
    for m in T["members"]:
        d.body.append(para(m, align="center", size=24, style="TitlePara"))
    d.body.append(para("", style="TitlePara"))
    d.body.append(para(T["supervisor"], align="center", size=24, style="TitlePara"))
    d.body.append(para(T["programme"], align="center", size=24, style="TitlePara"))
    d.body.append(para(T["uni"], align="center", size=26, bold=True, style="TitlePara"))

    i = 0
    num_id = None
    first_h1 = True
    pending_table_caption = None
    buf = []

    def flush():
        nonlocal buf
        if buf:
            d.body.append(para(" ".join(buf), style="BodyText"))
            buf = []

    while i < len(lines):
        ln = lines[i].rstrip()
        s = ln.strip()
        if not s:
            flush()
            num_id = None if not (i + 1 < len(lines) and re.match(r"^(- |\d+\. )", lines[i + 1].strip() or "")) else num_id
            i += 1
            continue
        if s == "@ACKNOWLEDGEMENTS":
            flush()
            d.body.append(para("Acknowledgements", style="FrontHeading", page_break_before=True))
        elif s == "@TOC":
            flush()
            d.body.append("@@TOC@@")
        elif s.startswith("### "):
            flush(); d.heading(s[4:], 3)
        elif s.startswith("## "):
            flush(); d.heading(s[3:], 2)
        elif s.startswith("# "):
            flush()
            if first_h1:
                d.body.append('<w:p><w:r><w:br w:type="page"/></w:r></w:p>')
                first_h1 = False
            d.heading(s[2:], 1)
        elif s.startswith("FIG:"):
            flush()
            path, cap, w = [x.strip() for x in s[4:].split("|")]
            d.image(path, cap, float(w))
        elif s.startswith("TABLE:"):
            flush(); pending_table_caption = s[6:].strip()
        elif s.startswith("|"):
            flush()
            rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                cells = [c for c in lines[i].strip().strip("|").split("|")]
                if not all(re.fullmatch(r"\s*:?-+:?\s*", c) for c in cells):
                    rows.append(cells)
                i += 1
            d.table(rows, pending_table_caption)
            pending_table_caption = None
            continue
        elif s.startswith("EQ:"):
            flush(); d.body.append(para(s[3:].strip(), style="Equation", align="center", italic=True))
        elif s.startswith("CODE:"):
            flush(); d.body.append(para("`" + s[5:].strip() + "`", style="CodeLine"))
        elif s.startswith("- "):
            flush()
            if num_id is None or d.nums[num_id - 1][1] != 1:
                num_id = d.new_num(1)
            d.list_item(s[2:], num_id)
        elif re.match(r"^\d+\. ", s) and not s.startswith(("1. Introduction",)):
            flush()
            if num_id is None or d.nums[num_id - 1][1] != 2:
                num_id = d.new_num(2)
            d.list_item(re.sub(r"^\d+\. ", "", s), num_id)
        elif s.startswith("[") and re.match(r"^\[\d+\] ", s):
            flush(); d.body.append(para(s, style="Reference"))
        else:
            buf.append(s)
        i += 1
    flush()

    # TOC
    toc = [para("Table of Contents", style="FrontHeading", page_break_before=True)]
    toc.append('<w:p><w:pPr><w:pStyle w:val="TOC1"/></w:pPr><w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r>'
               '<w:r><w:instrText xml:space="preserve"> TOC \\o "1-2" \\h \\z \\u </w:instrText></w:r>'
               '<w:r><w:fldChar w:fldCharType="separate"/></w:r></w:p>')
    for lvl, text, name in d.headings:
        if lvl > 2:
            continue
        toc.append(f'<w:p><w:pPr><w:pStyle w:val="TOC{lvl}"/></w:pPr>'
                   f'<w:hyperlink w:anchor="{name}" w:history="1">{runs(text)}</w:hyperlink></w:p>')
    toc.append('<w:p><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>')
    body = "".join("".join(toc) if b == "@@TOC@@" else b for b in d.body)

    footer_rid = d.rel("footer1.xml", "http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer")
    sect = (f'<w:sectPr><w:footerReference w:type="default" r:id="{footer_rid}"/>'
            '<w:pgSz w:w="11906" w:h="16838"/>'
            '<w:pgMar w:top="1418" w:right="1418" w:bottom="1418" w:left="1418" w:header="709" w:footer="709" w:gutter="0"/>'
            '<w:titlePg/></w:sectPr>')
    NS = ('xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" '
          'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
          'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" '
          'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
          'xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"')
    document = f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document {NS}><w:body>{body}{sect}</w:body></w:document>'

    def rpr(size, bold=False, italic=False, font=FONT):
        return (f'<w:rPr><w:rFonts w:ascii="{font}" w:hAnsi="{font}" w:cs="{font}"/>' + ("<w:b/>" if bold else "") +
                ("<w:i/>" if italic else "") + f'<w:sz w:val="{size}"/><w:szCs w:val="{size}"/></w:rPr>')

    def pstyle(sid, name, ppr, rp, based="Normal", nxt="Normal", outline=None):
        ol = f'<w:outlineLvl w:val="{outline}"/>' if outline is not None else ""
        return (f'<w:style w:type="paragraph" w:styleId="{sid}"><w:name w:val="{name}"/><w:basedOn w:val="{based}"/>'
                f'<w:next w:val="{nxt}"/><w:qFormat/><w:pPr>{ppr}{ol}</w:pPr>{rp}</w:style>')
    body_sp = '<w:spacing w:before="0" w:after="160" w:line="360" w:lineRule="auto"/>'
    styles = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
              '<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
              f'<w:docDefaults><w:rPrDefault>{rpr(24)}</w:rPrDefault><w:pPrDefault><w:pPr>{body_sp}</w:pPr></w:pPrDefault></w:docDefaults>'
              f'<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:pPr>{body_sp}<w:jc w:val="both"/></w:pPr>{rpr(24)}</w:style>'
              + pstyle("BodyText", "Body Text", f'{body_sp}<w:jc w:val="both"/>', rpr(24))
              + pstyle("Heading1", "heading 1", '<w:keepNext/><w:keepLines/><w:spacing w:before="360" w:after="160" w:line="360" w:lineRule="auto"/><w:jc w:val="left"/>', rpr(32, True), outline=0)
              + pstyle("Heading2", "heading 2", '<w:keepNext/><w:keepLines/><w:spacing w:before="240" w:after="120" w:line="360" w:lineRule="auto"/><w:jc w:val="left"/>', rpr(28, True), outline=1)
              + pstyle("Heading3", "heading 3", '<w:keepNext/><w:keepLines/><w:spacing w:before="200" w:after="100" w:line="360" w:lineRule="auto"/><w:jc w:val="left"/>', rpr(24, True, True), outline=2)
              + pstyle("FrontHeading", "Front Heading", '<w:keepNext/><w:spacing w:before="0" w:after="240"/><w:jc w:val="left"/>', rpr(32, True))
              + pstyle("TitlePara", "Title Line", '<w:spacing w:before="0" w:after="120" w:line="276" w:lineRule="auto"/><w:jc w:val="center"/>', rpr(24))
              + pstyle("TitleSpace", "Title Space", '<w:spacing w:before="2400" w:after="0"/>', rpr(24))
              + pstyle("Caption", "caption", '<w:spacing w:before="60" w:after="240" w:line="276" w:lineRule="auto"/><w:jc w:val="center"/>', rpr(22, False, True))
              + pstyle("FigurePara", "Figure", '<w:spacing w:before="120" w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="center"/>', rpr(24))
              + pstyle("TableText", "Table Text", '<w:spacing w:before="20" w:after="20" w:line="240" w:lineRule="auto"/><w:jc w:val="left"/>', rpr(20))
              + pstyle("AfterTable", "After Table", '<w:spacing w:before="0" w:after="120" w:line="240" w:lineRule="auto"/>', rpr(12))
              + pstyle("ListParagraph", "List Paragraph", f'<w:spacing w:before="0" w:after="80" w:line="360" w:lineRule="auto"/><w:ind w:left="720" w:hanging="360"/><w:jc w:val="both"/>', rpr(24))
              + pstyle("Equation", "Equation", '<w:spacing w:before="120" w:after="200" w:line="276" w:lineRule="auto"/><w:jc w:val="center"/>', rpr(24, False, True))
              + pstyle("CodeLine", "Code Line", '<w:spacing w:before="0" w:after="40" w:line="240" w:lineRule="auto"/><w:ind w:left="567"/><w:jc w:val="left"/>', rpr(20, font="Courier New"))
              + pstyle("Reference", "Reference", '<w:spacing w:before="0" w:after="160" w:line="276" w:lineRule="auto"/><w:ind w:left="567" w:hanging="567"/><w:jc w:val="left"/>', rpr(24))
              + pstyle("TOC1", "toc 1", '<w:spacing w:before="60" w:after="60" w:line="276" w:lineRule="auto"/><w:jc w:val="left"/>', rpr(24, True))
              + pstyle("TOC2", "toc 2", '<w:spacing w:before="0" w:after="40" w:line="276" w:lineRule="auto"/><w:ind w:left="440"/><w:jc w:val="left"/>', rpr(24))
              + '<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:tblPr><w:tblBorders>'
              '<w:top w:val="single" w:sz="4" w:space="0" w:color="808080"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="808080"/>'
              '</w:tblBorders></w:tblPr></w:style>'
              '</w:styles>')
    absn = ('<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/>'
            '<w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr>'
            f'<w:rPr><w:rFonts w:ascii="{FONT}" w:hAnsi="{FONT}"/></w:rPr></w:lvl></w:abstractNum>'
            '<w:abstractNum w:abstractNumId="2"><w:multiLevelType w:val="singleLevel"/><w:lvl w:ilvl="0"><w:start w:val="1"/>'
            '<w:numFmt w:val="decimal"/><w:lvlText w:val="%1."/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="720" w:hanging="360"/></w:pPr></w:lvl></w:abstractNum>')
    nums = "".join(f'<w:num w:numId="{n}"><w:abstractNumId w:val="{a}"/>' +
                   ('<w:lvlOverride w:ilvl="0"><w:startOverride w:val="1"/></w:lvlOverride>' if a == 2 else '') + '</w:num>'
                   for n, a in d.nums)
    numbering = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                 f'<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">{absn}{nums}</w:numbering>')
    footer = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
              '<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:jc w:val="right"/></w:pPr>'
              '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r>'
              '<w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>')
    settings = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:updateFields w:val="true"/></w:settings>')
    rels_doc = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
                '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>'
                '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>'
                + "".join(f'<Relationship Id="{r}" Type="{t}" Target="{tg}"/>' for r, tg, t in d.rels) + '</Relationships>')
    ctypes = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
              '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
              '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
              '<Default Extension="xml" ContentType="application/xml"/>'
              '<Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/>'
              '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
              '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
              '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>'
              '<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>'
              '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>'
              '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'
              '</Types>')
    root_rels = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                 '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                 '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
                 '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>'
                 '</Relationships>')
    core = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" '
            'xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>Picky: Berry Picker Assistant</dc:title>'
            '<dc:creator>Team Picky</dc:creator></cp:coreProperties>')
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("[Content_Types].xml", ctypes)
        z.writestr("_rels/.rels", root_rels)
        z.writestr("docProps/core.xml", core)
        z.writestr("word/document.xml", document)
        z.writestr("word/styles.xml", styles)
        z.writestr("word/numbering.xml", numbering)
        z.writestr("word/settings.xml", settings)
        z.writestr("word/footer1.xml", footer)
        z.writestr("word/_rels/document.xml.rels", rels_doc)
        for name, full in d.media:
            z.write(full, f"word/media/{name}")
    print("figures:", len(d.media), "headings:", len(d.headings), "lists:", len(d.nums))


build()
