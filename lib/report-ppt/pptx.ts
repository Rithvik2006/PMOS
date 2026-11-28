import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import { columnScaleMax, pieSectors, type ReportBlock } from "@/lib/report-doc/types";
import { tableColumnWeights, type Deck, type DeckSlide } from "@/lib/report-ppt/deck";

// Renders a Deck into the Roohafza GB template (lib/report-ppt/template.pptx).
// The template's top/bottom border tiles and the Roohafza logo (whose image
// includes the "THE PEOPLE BEHIND PEOPLE" tagline) are copied byte-for-byte
// from its two sample slides onto every generated slide; only the text and
// content areas are generated. Fonts: Samarkan (titles) and Tex Gyre Termes
// Bold (headings, numbers), both embedded in the template, and Lexend Deca
// (body), which must be installed where the deck is presented.

const TEMPLATE_PATH = path.join(process.cwd(), "lib", "report-ppt", "template.pptx");

// Slide geometry (EMU), matching the template's 20" x 11.25" slides.
const SLIDE_W = 18288000;
const LEFT = 626065;
const CONTENT_W = SLIDE_W - LEFT * 2;
const BODY_BOTTOM = 9050000; // bottom border starts at 9,258,300
const PT = 12700; // EMU per point

const FONT = { title: "Samarkan", heading: "Tex Gyre Termes Bold", body: "Lexend Deca" } as const;
const COLOR = {
  red: "9F000C",
  maroon: "811513",
  ink: "2B1A1A",
  muted: "6B5B53",
  card: "FFFBF5",
  cardLine: "E3D3BF",
  track: "E9DFCF",
  band: "F5EEE2",
  white: "FFFFFF",
};
const SERIES = ["9F000C", "D4A24C", "C26A5A", "5C0A0A", "8C7B6B", "B85C38"];

const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    // Strip characters XML 1.0 can't carry.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");

const fmt = (v: number, suffix = "") =>
  `${Number.isInteger(v) ? v.toLocaleString("en-IN") : v.toFixed(1)}${suffix}`;

// ---------- DrawingML builders ----------

type Run = { text: string; font: keyof typeof FONT; size: number; color: string; bold?: boolean };
type Para = { runs: Run[]; align?: "l" | "ctr" | "r"; spaceAfter?: number };

function runXml(r: Run) {
  const face = FONT[r.font];
  const bold = r.bold ?? r.font === "heading";
  return `<a:r><a:rPr lang="en-US" sz="${Math.round(r.size * 100)}" b="${bold ? 1 : 0}" dirty="0"><a:solidFill><a:srgbClr val="${r.color}"/></a:solidFill><a:latin typeface="${face}"/><a:ea typeface="${face}"/><a:cs typeface="${face}"/><a:sym typeface="${face}"/></a:rPr><a:t>${esc(r.text)}</a:t></a:r>`;
}

function parasXml(paras: Para[]) {
  return paras
    .map((p) => {
      const ppr = `<a:pPr algn="${p.align ?? "l"}">${p.spaceAfter ? `<a:spcAft><a:spcPts val="${p.spaceAfter * 100}"/></a:spcAft>` : ""}</a:pPr>`;
      const runs = p.runs.filter((r) => r.text.length > 0);
      const endSize = Math.round((p.runs[0]?.size ?? 12) * 100);
      return `<a:p>${ppr}${runs.map(runXml).join("")}<a:endParaRPr lang="en-US" sz="${endSize}" dirty="0"/></a:p>`;
    })
    .join("");
}

// Splits text on newlines into paragraphs with the same style.
function textParas(text: string, style: Omit<Run, "text">, align: Para["align"] = "l", spaceAfter?: number): Para[] {
  return text.split("\n").map((line) => ({ runs: [{ ...style, text: line }], align, spaceAfter }));
}

class SlideBuilder {
  private shapes: string[] = [];
  private nextId = 20; // template frame shapes use ids 2-11

  private id() {
    return this.nextId++;
  }

  shape(opts: {
    x: number;
    y: number;
    w: number;
    h: number;
    geom?: "rect" | "roundRect";
    points?: number[][];
    fill?: string;
    line?: { color: string; width: number };
    paras?: Para[];
    anchor?: "t" | "ctr" | "b";
    insets?: [number, number, number, number];
    name?: string;
  }) {
    const id = this.id();
    const geom = opts.geom ?? "rect";
    const av = geom === "roundRect" ? `<a:avLst><a:gd name="adj" fmla="val 8000"/></a:avLst>` : "<a:avLst/>";
    const geometry = opts.points
      ? `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="l" t="t" r="r" b="b"/><a:pathLst><a:path w="10000" h="10000">${opts.points.map(([x, y], i) => {
        const tag = i === 0 ? "moveTo" : "lnTo";
        return `<a:${tag}><a:pt x="${Math.round(x * 100)}" y="${Math.round(y * 100)}"/></a:${tag}>`;
      }).join("")}<a:close/></a:path></a:pathLst></a:custGeom>`
      : `<a:prstGeom prst="${geom}">${av}</a:prstGeom>`;
    const fill = opts.fill ? `<a:solidFill><a:srgbClr val="${opts.fill}"/></a:solidFill>` : "<a:noFill/>";
    const line = opts.line
      ? `<a:ln w="${opts.line.width}"><a:solidFill><a:srgbClr val="${opts.line.color}"/></a:solidFill></a:ln>`
      : "<a:ln><a:noFill/></a:ln>";
    const [l, t, r, b] = opts.insets ?? [0, 0, 0, 0];
    const body = opts.paras
      ? `<p:txBody><a:bodyPr wrap="square" lIns="${l}" tIns="${t}" rIns="${r}" bIns="${b}" anchor="${opts.anchor ?? "t"}" rtlCol="0"><a:normAutofit/></a:bodyPr><a:lstStyle/>${parasXml(opts.paras)}</p:txBody>`
      : `<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="en-US" dirty="0"/></a:p></p:txBody>`;
    this.shapes.push(
      `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${esc(opts.name ?? `Shape ${id}`)}"/><p:cNvSpPr${opts.paras && !opts.fill ? ` txBox="1"` : ""}/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${Math.round(opts.x)}" y="${Math.round(opts.y)}"/><a:ext cx="${Math.max(1, Math.round(opts.w))}" cy="${Math.max(1, Math.round(opts.h))}"/></a:xfrm>${geometry}${fill}${line}</p:spPr>${body}</p:sp>`,
    );
  }

  text(x: number, y: number, w: number, h: number, paras: Para[], anchor: "t" | "ctr" | "b" = "t") {
    this.shape({ x, y, w, h, paras, anchor });
  }

  table(x: number, y: number, w: number, columns: string[], rows: string[][], numeric: number[] = []) {
    const id = this.id();
    // Column widths proportional to content length, clamped.
    const weights = tableColumnWeights(columns, rows, numeric);
    const total = weights.reduce((s, v) => s + v, 0);
    const widths = weights.map((v) => Math.floor((v / total) * w));
    const rowH = 600000;
    const cell = (text: string, opts: { header: boolean; band: boolean; numeric: boolean }) => {
      const run: Run = opts.header
        ? { text, font: "body", size: 22, color: COLOR.white, bold: true }
        : { text, font: "body", size: 22, color: COLOR.ink };
      const fill = opts.header ? COLOR.red : opts.band ? COLOR.band : COLOR.card;
      return `<a:tc><a:txBody><a:bodyPr/><a:lstStyle/>${parasXml([{ runs: [run], align: opts.numeric ? "r" : "l" }])}</a:txBody><a:tcPr marL="114300" marR="114300" marT="64008" marB="64008" anchor="ctr"><a:lnB w="9525"><a:solidFill><a:srgbClr val="${COLOR.cardLine}"/></a:solidFill></a:lnB><a:solidFill><a:srgbClr val="${fill}"/></a:solidFill></a:tcPr></a:tc>`;
    };
    const header = `<a:tr h="${rowH}">${columns.map((c, i) => cell(c, { header: true, band: false, numeric: numeric.includes(i) })).join("")}</a:tr>`;
    const body = rows
      .map(
        (r, ri) =>
          `<a:tr h="${rowH}">${columns.map((_, ci) => cell(r[ci] ?? "", { header: false, band: ri % 2 === 1, numeric: numeric.includes(ci) })).join("")}</a:tr>`,
      )
      .join("");
    this.shapes.push(
      `<p:graphicFrame><p:nvGraphicFramePr><p:cNvPr id="${id}" name="Table ${id}"/><p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr><p:nvPr/></p:nvGraphicFramePr><p:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${rowH * (rows.length + 1)}"/></p:xfrm><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table"><a:tbl><a:tblPr firstRow="1" bandRow="1"/><a:tblGrid>${widths.map((cw) => `<a:gridCol w="${cw}"/>`).join("")}</a:tblGrid>${header}${body}</a:tbl></a:graphicData></a:graphic></p:graphicFrame>`,
    );
  }

  xml(frame: string) {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="F2EFE2"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${frame}${this.shapes.join("")}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
  }
}

// ---------- Text sizing (estimates; Samarkan is wide, Lexend medium) ----------

function fitSize(text: string, widthPt: number, maxPt: number, minPt: number, widthPerEm: number) {
  const size = widthPt / Math.max(1, text.length * widthPerEm);
  return Math.max(minPt, Math.min(maxPt, Math.floor(size)));
}

const lines = (text: string, widthPt: number, sizePt: number, widthPerEm = 0.52) =>
  Math.max(1, Math.ceil((text.length * sizePt * widthPerEm) / widthPt));

// ---------- Body blocks ----------

function legend(s: SlideBuilder, series: string[], x: number, y: number) {
  if (series.length < 2) return 0;
  let cx = x;
  series.forEach((name, i) => {
    s.shape({ x: cx, y: y + 60000, w: 220000, h: 220000, fill: SERIES[i % SERIES.length] });
    const w = (name.length * 22 * 0.55 + 20) * PT;
    s.text(cx + 300000, y, w, 340000, [{ runs: [{ text: name, font: "body", size: 22, color: COLOR.muted }] }], "ctr");
    cx += 300000 + w + 300000;
  });
  return 500000;
}

function renderBlock(s: SlideBuilder, block: ReportBlock, top: number, x = LEFT, w = CONTENT_W) {
  const h = BODY_BOTTOM - top;

  switch (block.type) {
    case "stats": {
      const n = block.items.length;
      const cols = n <= 4 ? n : Math.ceil(n / 2);
      const rows = Math.ceil(n / cols);
      const gap = 320000;
      const tileW = (w - gap * (cols - 1)) / cols;
      const tileH = Math.min(2900000, (h - gap * (rows - 1)) / rows);
      const valueSize = cols >= 4 ? (rows > 1 ? 64 : 72) : 88;
      block.items.forEach((item, i) => {
        const cx = x + (i % cols) * (tileW + gap);
        const cy = top + Math.floor(i / cols) * (tileH + gap);
        const paras: Para[] = [
          { runs: [{ text: item.label.toUpperCase(), font: "body", size: 21, color: COLOR.maroon }], spaceAfter: 8 },
          { runs: [{ text: item.value, font: "heading", size: valueSize, color: COLOR.red }], spaceAfter: 8 },
        ];
        if (item.sub) paras.push({ runs: [{ text: item.sub, font: "body", size: 19, color: COLOR.muted }] });
        s.shape({
          x: cx,
          y: cy,
          w: tileW,
          h: tileH,
          geom: "roundRect",
          fill: COLOR.card,
          line: { color: COLOR.cardLine, width: 12700 },
          paras,
          anchor: "ctr",
          insets: [300000, 200000, 300000, 200000],
        });
      });
      return;
    }
    case "pie": {
      const sectors = pieSectors(block.slices);
      const diameter = Math.min(h, w * 0.36, 4200000);
      const legendX = x + diameter + 460000;
      const rowH = Math.min(670000, h / Math.max(sectors.length, 1));
      sectors.forEach((sector, index) => {
        const fill = sector.color.slice(1);
        s.shape({ x, y: top, w: diameter, h: diameter, points: sector.points, fill });
        const rowY = top + rowH * index;
        s.shape({ x: legendX, y: rowY + 120000, w: 210000, h: 210000, fill });
        s.text(legendX + 350000, rowY, x + w - legendX - 350000, rowH,
          textParas(`${sector.label} · ${sector.count} (${sector.percent}%)`, { font: "body", size: 20, color: COLOR.ink }), "ctr");
      });
      return;
    }
    case "bars": {
      const legendH = legend(s, block.series, x, top);
      const areaTop = top + legendH;
      const rowsN = Math.max(1, block.rows.length);
      if (block.rows.length === 0) {
        s.text(x, areaTop, w, 600000, [{ runs: [{ text: "No data for this period.", font: "body", size: 28, color: COLOR.muted }] }]);
        return;
      }
      const rowH = Math.min(1150000, (BODY_BOTTOM - areaTop) / rowsN);
      const longestLabel = Math.max(...block.rows.map((r) => r.label.length));
      const labelW = w * (longestLabel > 40 ? 0.42 : longestLabel > 24 ? 0.36 : 0.3);
      const valueW = Math.min(3000000, w * 0.24);
      const barX = x + labelW + 200000;
      const barW = w - labelW - valueW - 400000;
      const max = block.max ?? Math.max(1, ...block.rows.flatMap((r) => r.values.map((v) => v ?? 0)));
      const seriesN = Math.max(1, block.series.length);
      const barH = Math.min(420000, (rowH * 0.62) / seriesN);
      block.rows.forEach((row, ri) => {
        const ry = areaTop + ri * rowH;
        s.text(x, ry, labelW, rowH, [{ runs: [{ text: row.label, font: "body", size: 26, color: COLOR.ink }] }], "ctr");
        const groupH = barH * seriesN + 40000 * (seriesN - 1);
        const gy = ry + (rowH - groupH) / 2;
        row.values.forEach((v, si) => {
          const by = gy + si * (barH + 40000);
          s.shape({ x: barX, y: by, w: barW, h: barH, fill: COLOR.track });
          if (v && v > 0) s.shape({ x: barX, y: by, w: Math.max(30000, Math.min(1, v / max) * barW), h: barH, fill: SERIES[si % SERIES.length] });
        });
        const label = block.valueLabels?.[ri] ?? row.values.map((v) => (v === null ? "—" : fmt(v, block.suffix))).join(" / ");
        s.text(barX + barW + 200000, ry, valueW, rowH, [{ runs: [{ text: label, font: "body", size: 24, color: COLOR.muted }], align: "r" }], "ctr");
      });
      return;
    }
    case "columns": {
      const legendH = legend(s, block.series, x, top);
      const labelH = 520000;
      const axisW = 900000;
      const chartTop = top + legendH + 350000; // room for value labels
      const chartH = Math.max(1200000, BODY_BOTTOM - labelH - chartTop);
      const base = chartTop + chartH;
      const plotX = x + axisW;
      const plotW = w - axisW;
      const max = columnScaleMax(block.values.flat(), block.max);
      for (let g = 0; g <= 4; g++) {
        const gy = base - (chartH * g) / 4;
        s.shape({ x: plotX, y: gy, w: plotW, h: 1, line: { color: COLOR.cardLine, width: 9525 } });
        const tick = (max * g) / 4;
        s.text(x, gy - 160000, axisW - 120000, 320000, [{ runs: [{ text: fmt(tick, block.suffix), font: "body", size: 18, color: COLOR.muted }], align: "r" }], "ctr");
      }
      const n = Math.max(1, block.categories.length);
      const slot = plotW / n;
      const seriesN = Math.max(1, block.series.length);
      const groupW = Math.min(slot * 0.7, 900000 * seriesN);
      const colW = groupW / seriesN;
      block.categories.forEach((cat, ci) => {
        const gx = plotX + ci * slot + (slot - groupW) / 2;
        block.series.forEach((_, si) => {
          const v = block.values[si]?.[ci] ?? null;
          if (v && v > 0) {
            const ch = Math.min(1, v / max) * chartH;
            s.shape({ x: gx + si * colW + 20000, y: base - ch, w: colW - 40000, h: ch, fill: SERIES[si % SERIES.length] });
            if (seriesN === 1 && n <= 16) {
              s.text(gx - 200000, base - ch - 360000, groupW + 400000, 340000, [{ runs: [{ text: fmt(v, block.suffix), font: "body", size: 20, color: COLOR.ink }], align: "ctr" }], "b");
            }
          }
        });
        s.text(plotX + ci * slot, base + 60000, slot, labelH, [{ runs: [{ text: cat, font: "body", size: n > 10 ? 16 : 20, color: COLOR.muted }], align: "ctr" }]);
      });
      return;
    }
    case "table": {
      if (block.rows.length === 0) {
        s.text(x, top, w, 700000, [{ runs: [{ text: block.empty ?? "Nothing to show.", font: "body", size: 28, color: COLOR.muted }] }]);
        return;
      }
      s.table(x, top, w, block.columns, block.rows, block.numeric);
      return;
    }
    case "list": {
      let y = top;
      const totalChars = block.items.reduce((sum, item) => sum + item.text.length, 0);
      const size = totalChars < 160 ? 34 : totalChars < 300 ? 30 : 26;
      for (const item of block.items) {
        const textLines = lines(item.text, (w - 400000) / PT, size);
        const itemH = (item.label ? 480000 : 0) + textLines * size * 1.3 * PT + 200000;
        s.shape({ x, y, w: 70000, h: itemH - 120000, fill: COLOR.red });
        const paras: Para[] = [];
        if (item.label) paras.push({ runs: [{ text: item.label, font: "body", size: 20, color: COLOR.maroon }], spaceAfter: 4 });
        paras.push(...textParas(item.text, { font: "body", size, color: COLOR.ink }));
        s.text(x + 300000, y, w - 300000, itemH, paras);
        y += itemH + 120000;
      }
      return;
    }
    case "text": {
      s.text(x, top, w, h, textParas(block.text, { font: "body", size: block.text.length < 220 ? 38 : block.text.length < 450 ? 32 : 28, color: block.muted ? COLOR.muted : COLOR.ink }, "l", 12));
      return;
    }
    default:
      return;
  }
}

// ---------- Slides ----------

function categoryBox(s: SlideBuilder, text: string) {
  // Template position; width extended up to the logo.
  const widthPt = 13000000 / PT;
  const size = fitSize(text, widthPt, 78, 34, 0.5);
  s.text(LEFT, 1273819, 13000000, 1324600, [{ runs: [{ text, font: "title", size, color: COLOR.red }] }], "b");
}

type SlideNotes = NonNullable<Extract<DeckSlide, { kind: "content" }>["notes"]>;

// All remarks for one slide: each remark is one paragraph with its label
// inline ("Name · Team · 5/10: remark"); picks the largest font and 1 or 2
// columns at which every remark fits, so none are split onto another slide.
function renderNotes(s: SlideBuilder, notes: SlideNotes, x: number, top: number, w: number, allowTwoColumns: boolean) {
  let y = top;
  if (notes.title) {
    s.text(x, y, w, 420000, [{ runs: [{ text: notes.title, font: "body", size: 20, color: COLOR.maroon, bold: true }] }]);
    y += 480000;
  }
  const h = BODY_BOTTOM - y;
  if (notes.items.length === 0) return;
  const gap = 70000;
  const colGap = 350000;
  const textOf = (item: { label?: string; text: string }) => (item.label ? `${item.label}: ${item.text}` : item.text);
  const itemHeight = (item: { label?: string; text: string }, size: number, colW: number) =>
    lines(textOf(item), (colW - 220000) / PT, size, 0.56) * size * 1.25 * PT + gap;
  const columnCounts = allowTwoColumns ? [1, 2] : [1];
  const sizes = [32, 28, 26, 24, 22, 20, 18, 16, 15, 14, 13, 12, 11, 10, 9];
  // Largest size first; at equal size prefer a single column.
  const candidates = sizes.flatMap((size) => columnCounts.map((cols) => ({ cols, size })));
  const fits =
    candidates.find(({ cols, size }) => {
      const colW = (w - colGap * (cols - 1)) / cols;
      let col = 0;
      let used = 0;
      for (const item of notes.items) {
        const ih = itemHeight(item, size, colW);
        if (used + ih > h) {
          col += 1;
          used = 0;
          if (col >= cols) return false;
        }
        used += ih;
      }
      return true;
    }) ?? { cols: columnCounts[columnCounts.length - 1], size: 9 };

  const colW = (w - colGap * (fits.cols - 1)) / fits.cols;
  let col = 0;
  let cy = y;
  for (const item of notes.items) {
    const ih = itemHeight(item, fits.size, colW);
    if (cy + ih > BODY_BOTTOM && col < fits.cols - 1) {
      col += 1;
      cy = y;
    }
    const cx = x + col * (colW + colGap);
    s.shape({ x: cx, y: cy + 15000, w: 40000, h: Math.max(80000, ih - gap - 10000), fill: COLOR.red });
    const runs: Run[] = [];
    if (item.label) runs.push({ text: `${item.label}: `, font: "body", size: fits.size, color: COLOR.maroon });
    runs.push({ text: item.text.replace(/\n+/g, " "), font: "body", size: fits.size, color: COLOR.ink });
    s.text(cx + 160000, cy, colW - 160000, ih - gap + 30000, [{ runs }]);
    cy += ih;
  }
}

function contentSlide(slide: Extract<DeckSlide, { kind: "content" }>, frame: string) {
  const s = new SlideBuilder();
  categoryBox(s, slide.category);
  let y = 2720000;
  if (slide.heading) {
    const size = slide.heading.length > 80 ? 34 : 40;
    const n = Math.min(3, lines(slide.heading, CONTENT_W / PT, size, 0.6));
    const h = n * size * 1.25 * PT;
    s.text(LEFT, y, CONTENT_W, h, [{ runs: [{ text: slide.heading, font: "heading", size, color: COLOR.ink }] }]);
    y += h + 80000;
  }
  if (slide.caption) {
    const n = Math.min(3, lines(slide.caption, CONTENT_W / PT, 22));
    const h = n * 22 * 1.35 * PT;
    s.text(LEFT, y, CONTENT_W, h, [{ runs: [{ text: slide.caption, font: "body", size: 22, color: COLOR.muted }] }]);
    y += h + 60000;
  }
  const bodyTop = y + 220000;
  if (slide.notes && slide.notes.items.length > 0) {
    if (slide.block) {
      // Chart on the left, every remark on the right; the more remarks,
      // the more room they get.
      const remarkChars = slide.notes.items.reduce((sum, i) => sum + i.text.length + (i.label?.length ?? 0), 0);
      const chartW = CONTENT_W * (remarkChars > 900 ? 0.38 : remarkChars > 450 ? 0.46 : 0.55);
      renderBlock(s, slide.block, bodyTop, LEFT, chartW);
      const notesX = LEFT + chartW + 450000;
      s.shape({ x: notesX - 230000, y: bodyTop, w: 12700, h: BODY_BOTTOM - bodyTop, fill: COLOR.cardLine });
      renderNotes(s, slide.notes, notesX, bodyTop, LEFT + CONTENT_W - notesX, remarkChars > 450);
    } else {
      renderNotes(s, slide.notes, LEFT, bodyTop, CONTENT_W, true);
    }
  } else if (slide.block) {
    renderBlock(s, slide.block, bodyTop);
  }
  return s.xml(frame);
}

function coverSlide(cover: { title: string; subtitle?: string; detail?: string }, frame: string) {
  const s = new SlideBuilder();
  const widthPt = 16230600 / PT;
  const titleSize = fitSize(cover.title, widthPt, 129, 60, 0.5);
  // Same positions and styles as the template cover; detail line added below.
  s.text(1028700, 3326106, 16230600, 2206013, [{ runs: [{ text: cover.title, font: "title", size: titleSize, color: COLOR.red }], align: "ctr" }], "b");
  if (cover.subtitle) {
    const subSize = fitSize(cover.subtitle, widthPt, 52, 30, 0.5);
    s.text(1028700, 5536868, 16230600, 900000, [{ runs: [{ text: cover.subtitle, font: "heading", size: subSize, color: "000000" }], align: "ctr" }]);
  }
  if (cover.detail) {
    s.text(1028700, 6600000, 16230600, 700000, [{ runs: [{ text: cover.detail, font: "body", size: 36, color: COLOR.maroon }], align: "ctr" }]);
  }
  return s.xml(frame);
}

// The template's fixed design elements, taken verbatim from its sample slides.
function pickShapes(slideXml: string, names: string[]) {
  const shapes = slideXml.match(/<p:sp>[\s\S]*?<\/p:sp>/g) ?? [];
  const picked = shapes.filter((sp) => names.some((n) => sp.includes(`name="${n}"`)));
  if (picked.length !== names.length) throw new Error("The PPT template is missing its border/logo elements.");
  return picked.join("");
}

let templateCache: Buffer | null = null;

export async function renderDeckPptx(deck: Deck): Promise<Uint8Array> {
  templateCache ??= await readFile(TEMPLATE_PATH);
  const zip = await JSZip.loadAsync(templateCache);

  const coverXml = await zip.file("ppt/slides/slide1.xml")!.async("string");
  const innerXml = await zip.file("ppt/slides/slide2.xml")!.async("string");
  const slideRels = await zip.file("ppt/slides/_rels/slide2.xml.rels")!.async("string");
  const borders = ["Freeform 2", "Freeform 3", "Freeform 4", "Freeform 5", "Freeform 6", "Freeform 7"];
  // Logo shapes (the tagline is part of the logo image).
  const coverFrame = pickShapes(coverXml, [...borders, "Freeform 10"]);
  const innerFrame = pickShapes(innerXml, [...borders, "Freeform 9"]);

  const xmls = [
    coverSlide(deck.cover, coverFrame),
    ...deck.slides.map((slide) =>
      slide.kind === "divider" ? coverSlide(slide, coverFrame) : contentSlide(slide, innerFrame),
    ),
  ];

  // Replace the template's two sample slides with the generated ones.
  zip.remove("ppt/slides/slide1.xml");
  zip.remove("ppt/slides/slide2.xml");
  zip.remove("ppt/slides/_rels/slide1.xml.rels");
  zip.remove("ppt/slides/_rels/slide2.xml.rels");
  xmls.forEach((xml, i) => {
    zip.file(`ppt/slides/slide${i + 1}.xml`, xml);
    zip.file(`ppt/slides/_rels/slide${i + 1}.xml.rels`, slideRels);
  });

  let presentation = await zip.file("ppt/presentation.xml")!.async("string");
  presentation = presentation.replace(
    /<p:sldIdLst>[\s\S]*?<\/p:sldIdLst>/,
    `<p:sldIdLst>${xmls.map((_, i) => `<p:sldId id="${256 + i}" r:id="rIdSlide${i + 1}"/>`).join("")}</p:sldIdLst>`,
  );
  zip.file("ppt/presentation.xml", presentation);

  let presRels = await zip.file("ppt/_rels/presentation.xml.rels")!.async("string");
  presRels = presRels.replace(/<Relationship [^>]*Target="slides\/slide\d+\.xml"[^>]*\/>/g, "");
  presRels = presRels.replace(
    "</Relationships>",
    `${xmls
      .map(
        (_, i) =>
          `<Relationship Id="rIdSlide${i + 1}" Target="slides/slide${i + 1}.xml" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide"/>`,
      )
      .join("")}</Relationships>`,
  );
  zip.file("ppt/_rels/presentation.xml.rels", presRels);

  let types = await zip.file("[Content_Types].xml")!.async("string");
  types = types.replace(/<Override [^>]*PartName="\/ppt\/slides\/slide\d+\.xml"[^>]*\/>/g, "");
  types = types.replace(
    "</Types>",
    `${xmls
      .map(
        (_, i) =>
          `<Override ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml" PartName="/ppt/slides/slide${i + 1}.xml"/>`,
      )
      .join("")}</Types>`,
  );
  zip.file("[Content_Types].xml", types);

  let app = await zip.file("docProps/app.xml")!.async("string");
  app = app.replace(/<Slides>\d+<\/Slides>/, `<Slides>${xmls.length}</Slides>`);
  zip.file("docProps/app.xml", app);
  zip.remove("docProps/thumbnail.jpeg");
  let rootRels = await zip.file("_rels/.rels")!.async("string");
  rootRels = rootRels.replace(/<Relationship [^>]*Target="docProps\/thumbnail\.jpeg"[^>]*\/>/g, "");
  zip.file("_rels/.rels", rootRels);

  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

export function pptxResponse(bytes: Uint8Array, filename: string) {
  const safeName = filename.replace(/[–—]/g, "-").replace(/[^\w\- .()]/g, "_");
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "Content-Disposition": `attachment; filename="${safeName}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
