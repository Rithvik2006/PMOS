import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";
import { columnScaleMax, pieSectors, REPORT_COLORS, type ReportBlock, type ReportDoc } from "@/lib/report-doc/types";

// Renders a ReportDoc as an A4 PDF: real text, tables and vector charts
// laid out as a document (not a screenshot of the web page).

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 40;
const CONTENT_W = PAGE_W - MARGIN * 2;
const FOOTER_H = 24;

const INK = rgb(0.09, 0.1, 0.13);
const MUTED = rgb(0.42, 0.45, 0.5);
const RULE = rgb(0.86, 0.88, 0.91);
const FILL = rgb(0.96, 0.97, 0.98);

function hex(color: string): RGB {
  const n = parseInt(color.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}
const ACCENT = hex(REPORT_COLORS[0]);
const SERIES = REPORT_COLORS.map(hex);

// The standard PDF fonts only cover Latin-1 (WinAnsi); map common
// typography to ASCII and replace anything else so drawing never throws.
const REPLACEMENTS: Record<string, string> = {
  "—": "-", "–": "-", "−": "-", "‘": "'", "’": "'", "“": '"', "”": '"',
  "…": "...", "•": "-", "₹": "Rs.", "≤": "<=", "≥": ">=", "→": "->", "✓": "v",
  " ": " ", "​": "",
};
export function pdfSafe(text: string): string {
  return text
    .replace(/[—–−‘’“”…•₹≤≥→✓ ​]/g, (c) => REPLACEMENTS[c] ?? "")
    .replace(/[\r\t]/g, " ")
    .replace(/[^\n\x20-\x7E\xA1-\xFF]/g, "?");
}

class Writer {
  doc: PDFDocument;
  font!: PDFFont;
  bold!: PDFFont;
  page!: PDFPage;
  y = 0;

  constructor(doc: PDFDocument) {
    this.doc = doc;
  }

  async init() {
    this.font = await this.doc.embedFont(StandardFonts.Helvetica);
    this.bold = await this.doc.embedFont(StandardFonts.HelveticaBold);
    this.newPage();
  }

  newPage() {
    this.page = this.doc.addPage([PAGE_W, PAGE_H]);
    this.y = PAGE_H - MARGIN;
  }

  // Starts a new page unless `height` still fits above the footer.
  ensure(height: number) {
    if (this.y - height < MARGIN + FOOTER_H) this.newPage();
  }

  width(text: string, size: number, font = this.font) {
    return font.widthOfTextAtSize(pdfSafe(text), size);
  }

  wrap(text: string, size: number, maxWidth: number, font = this.font): string[] {
    const out: string[] = [];
    for (const paragraph of pdfSafe(text).split("\n")) {
      const words = paragraph.split(/\s+/).filter(Boolean);
      let line = "";
      for (const word of words) {
        const candidate = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
          line = candidate;
          continue;
        }
        if (line) out.push(line);
        // A single word longer than the line: hard-break it.
        let rest = word;
        while (font.widthOfTextAtSize(rest, size) > maxWidth && rest.length > 1) {
          let cut = rest.length - 1;
          while (cut > 1 && font.widthOfTextAtSize(rest.slice(0, cut), size) > maxWidth) cut--;
          out.push(rest.slice(0, cut));
          rest = rest.slice(cut);
        }
        line = rest;
      }
      out.push(line);
    }
    return out;
  }

  truncate(text: string, size: number, maxWidth: number, font = this.font) {
    let t = pdfSafe(text);
    if (font.widthOfTextAtSize(t, size) <= maxWidth) return t;
    while (t.length > 1 && font.widthOfTextAtSize(`${t}...`, size) > maxWidth) t = t.slice(0, -1);
    return `${t}...`;
  }

  text(text: string, x: number, y: number, size: number, opts: { font?: PDFFont; color?: RGB } = {}) {
    this.page.drawText(pdfSafe(text), { x, y, size, font: opts.font ?? this.font, color: opts.color ?? INK });
  }

  // Wrapped paragraph at the cursor.
  paragraph(text: string, size: number, opts: { font?: PDFFont; color?: RGB; indent?: number; width?: number } = {}) {
    const lineH = size * 1.35;
    const indent = opts.indent ?? 0;
    const lines = this.wrap(text, size, (opts.width ?? CONTENT_W) - indent, opts.font);
    for (const line of lines) {
      this.ensure(lineH);
      this.text(line, MARGIN + indent, this.y - size, size, opts);
      this.y -= lineH;
    }
  }
}

function drawLegend(w: Writer, series: string[]) {
  if (series.length < 2) return;
  w.ensure(14);
  let x = MARGIN;
  series.forEach((s, i) => {
    w.page.drawRectangle({ x, y: w.y - 8, width: 8, height: 8, color: SERIES[i % SERIES.length] });
    w.text(s, x + 11, w.y - 7.5, 8, { color: MUTED });
    x += 11 + w.width(s, 8) + 14;
  });
  w.y -= 14;
}

function blockTitle(w: Writer, title: string | undefined) {
  if (!title) return;
  w.ensure(18);
  w.text(title, MARGIN, w.y - 10, 10, { font: w.bold });
  w.y -= 16;
}

// Rough height a block needs, used to keep a subheading together with the
// text and chart that follow it instead of leaving it alone at a page end.
function estimateHeight(block: ReportBlock): number {
  switch (block.type) {
    case "text":
      return 16;
    case "columns":
      return (block.height === "compact" ? 60 : 110) + 40;
    case "bars":
      return 20 + block.rows.length * Math.max(14, block.series.length * 9 + 5);
    case "stats":
      return 64;
    default:
      return 30;
  }
}

function renderBlock(w: Writer, block: ReportBlock) {
  switch (block.type) {
    case "heading": {
      w.ensure(70); // keep the heading with what follows
      w.y -= 10;
      w.text(block.text, MARGIN, w.y - 14, 14, { font: w.bold, color: ACCENT });
      w.y -= 20;
      w.page.drawLine({ start: { x: MARGIN, y: w.y }, end: { x: PAGE_W - MARGIN, y: w.y }, thickness: 0.8, color: RULE });
      w.y -= 10;
      return;
    }
    case "subheading": {
      w.ensure(40);
      w.y -= 4;
      w.text(block.text, MARGIN, w.y - 11, 11, { font: w.bold });
      w.y -= 17;
      return;
    }
    case "text": {
      w.paragraph(block.text, 9.5, { color: block.muted ? MUTED : INK });
      w.y -= 4;
      return;
    }
    case "stats": {
      const perRow = 4;
      const gap = 8;
      const tileW = (CONTENT_W - gap * (perRow - 1)) / perRow;
      const tileH = 54;
      for (let i = 0; i < block.items.length; i += perRow) {
        w.ensure(tileH + gap);
        block.items.slice(i, i + perRow).forEach((item, j) => {
          const x = MARGIN + j * (tileW + gap);
          const top = w.y;
          w.page.drawRectangle({ x, y: top - tileH, width: tileW, height: tileH, color: FILL, borderColor: RULE, borderWidth: 0.6 });
          w.text(w.truncate(item.label.toUpperCase(), 7, tileW - 12), x + 6, top - 12, 7, { color: MUTED });
          w.text(w.truncate(item.value, 16, tileW - 12, w.bold), x + 6, top - 32, 16, { font: w.bold });
          if (item.sub) w.text(w.truncate(item.sub, 7, tileW - 12), x + 6, top - 45, 7, { color: MUTED });
        });
        w.y -= tileH + gap;
      }
      w.y -= 2;
      return;
    }
    case "pie": {
      const sectors = pieSectors(block.slices);
      const diameter = 108;
      const legendX = MARGIN + diameter + 16;
      const legends = sectors.map((sector) => w.wrap(`${sector.label} · ${sector.count} (${sector.percent}%)`, 9, CONTENT_W - diameter - 30));
      const height = Math.max(diameter, legends.reduce((sum, lines) => sum + lines.length * 12 + 5, 0));
      w.ensure(height + 42);
      blockTitle(w, block.title);
      let y = w.y - 7;
      sectors.forEach((sector, index) => {
        const svg = sector.points.map(([x, y], i) => `${i === 0 ? "M" : "L"} ${x} ${y}`).join(" ") + " Z";
        w.page.drawSvgPath(svg, { x: MARGIN, y: w.y, scale: diameter / 100, color: hex(sector.color) });
        w.page.drawRectangle({ x: legendX, y: y - 7, width: 7, height: 7, color: hex(sector.color) });
        for (const label of legends[index]) {
          w.text(label, legendX + 12, y - 7, 9);
          y -= 12;
        }
        y -= 5;
      });
      w.y -= height + 12;
      return;
    }
    case "bars": {
      blockTitle(w, block.title);
      drawLegend(w, block.series);
      const labelW = CONTENT_W * 0.32;
      const valueW = 80;
      const barAreaW = CONTENT_W - labelW - valueW - 8;
      const max = block.max ?? Math.max(1, ...block.rows.flatMap((r) => r.values.map((v) => v ?? 0)));
      const barH = 7;
      const rowH = Math.max(14, block.series.length * (barH + 2) + 5);
      if (block.rows.length === 0) {
        w.paragraph("No data for this period.", 9, { color: MUTED });
        return;
      }
      block.rows.forEach((row, ri) => {
        w.ensure(rowH);
        const top = w.y;
        w.text(w.truncate(row.label, 8.5, labelW - 6), MARGIN, top - rowH / 2 - 3, 8.5);
        row.values.forEach((v, si) => {
          const y = top - 3 - si * (barH + 2) - barH;
          w.page.drawRectangle({ x: MARGIN + labelW, y, width: barAreaW, height: barH, color: FILL });
          const width = v && v > 0 ? Math.max(1.5, Math.min(1, v / max) * barAreaW) : 0;
          if (width > 0) w.page.drawRectangle({ x: MARGIN + labelW, y, width, height: barH, color: SERIES[si % SERIES.length] });
        });
        const label =
          block.valueLabels?.[ri] ??
          row.values.map((v) => (v === null ? "-" : `${Number.isInteger(v) ? v : v.toFixed(1)}${block.suffix ?? ""}`)).join(" / ");
        w.text(w.truncate(label, 8, valueW), MARGIN + labelW + barAreaW + 8, top - rowH / 2 - 3, 8, { color: MUTED });
        w.y -= rowH;
      });
      w.y -= 6;
      return;
    }
    case "columns": {
      blockTitle(w, block.title);
      drawLegend(w, block.series);
      const chartH = block.height === "compact" ? 60 : 110;
      const labelH = 22;
      w.ensure(chartH + labelH + 6);
      const max = columnScaleMax(block.values.flat(), block.max);
      const top = w.y;
      const base = top - chartH;
      const axisW = 26;
      const plotW = CONTENT_W - axisW;
      // Gridlines + scale.
      for (let g = 0; g <= 4; g++) {
        const y = base + (chartH * g) / 4;
        w.page.drawLine({ start: { x: MARGIN + axisW, y }, end: { x: PAGE_W - MARGIN, y }, thickness: 0.4, color: RULE });
        const tick = (max * g) / 4;
        w.text(`${Number.isInteger(tick) ? tick : tick.toFixed(1)}${block.suffix ?? ""}`, MARGIN, y - 3, 6.5, { color: MUTED });
      }
      const n = Math.max(1, block.categories.length);
      const slot = plotW / n;
      const groupW = Math.min(slot * 0.75, 18 * block.series.length);
      const barW = groupW / block.series.length;
      block.categories.forEach((cat, ci) => {
        const gx = MARGIN + axisW + ci * slot + (slot - groupW) / 2;
        block.series.forEach((_, si) => {
          const v = block.values[si]?.[ci] ?? null;
          if (v && v > 0) {
            const h = Math.min(1, v / max) * chartH;
            w.page.drawRectangle({ x: gx + si * barW, y: base, width: barW - 1, height: h, color: SERIES[si % SERIES.length] });
            if (n <= 14 && block.series.length === 1) {
              const label = `${Number.isInteger(v) ? v : v.toFixed(1)}${block.suffix ?? ""}`;
              w.text(label, gx + si * barW + (barW - w.width(label, 6.5)) / 2, base + h + 2, 6.5, { color: MUTED });
            }
          }
        });
        const label = w.truncate(cat, 6.5, slot - 2);
        w.text(label, MARGIN + axisW + ci * slot + (slot - w.width(label, 6.5)) / 2, base - 10, 6.5, { color: MUTED });
      });
      w.y = base - labelH;
      return;
    }
    case "table": {
      blockTitle(w, block.title);
      if (block.rows.length === 0) {
        w.paragraph(block.empty ?? "Nothing to show.", 9, { color: MUTED });
        w.y -= 4;
        return;
      }
      const size = 8;
      const pad = 4;
      // Column widths: proportional to content, numeric columns kept narrow.
      const weights = block.columns.map((c, i) => {
        const longest = Math.max(w.width(c, size, w.bold), ...block.rows.map((r) => w.width(r[i] ?? "", size)));
        return Math.min(Math.max(longest, 30), block.numeric?.includes(i) ? 90 : 260);
      });
      const total = weights.reduce((s, x) => s + x, 0);
      const widths = weights.map((x) => (x / total) * CONTENT_W);
      const drawHeader = () => {
        const lines = block.columns.map((c, i) => w.wrap(c, size, widths[i] - pad * 2, w.bold));
        const h = Math.max(...lines.map((l) => l.length)) * (size * 1.3) + pad * 2;
        w.ensure(h + 14);
        w.page.drawRectangle({ x: MARGIN, y: w.y - h, width: CONTENT_W, height: h, color: FILL });
        let x = MARGIN;
        lines.forEach((ls, i) => {
          ls.forEach((line, li) => {
            const lx = block.numeric?.includes(i) ? x + widths[i] - pad - w.width(line, size, w.bold) : x + pad;
            w.text(line, lx, w.y - pad - size - li * size * 1.3, size, { font: w.bold });
          });
          x += widths[i];
        });
        w.y -= h;
      };
      drawHeader();
      for (const row of block.rows) {
        const lines = row.map((cell, i) => w.wrap(cell ?? "", size, widths[i] - pad * 2));
        const h = Math.max(1, ...lines.map((l) => l.length)) * (size * 1.3) + pad * 2;
        if (w.y - h < MARGIN + FOOTER_H) {
          w.newPage();
          drawHeader();
        }
        let x = MARGIN;
        lines.forEach((ls, i) => {
          ls.forEach((line, li) => {
            const lx = block.numeric?.includes(i) ? x + widths[i] - pad - w.width(line, size) : x + pad;
            w.text(line, lx, w.y - pad - size - li * size * 1.3, size);
          });
          x += widths[i];
        });
        w.y -= h;
        w.page.drawLine({ start: { x: MARGIN, y: w.y }, end: { x: PAGE_W - MARGIN, y: w.y }, thickness: 0.4, color: RULE });
      }
      w.y -= 10;
      return;
    }
    case "list": {
      blockTitle(w, block.title);
      for (const item of block.items) {
        w.ensure(14);
        w.text("-", MARGIN + 2, w.y - 9, 9, { color: MUTED });
        if (item.label) {
          w.paragraph(item.label, 7.5, { color: MUTED, indent: 12 });
        }
        w.paragraph(item.text, 9, { indent: 12 });
        w.y -= 3;
      }
      w.y -= 4;
      return;
    }
  }
}

export async function renderReportPdf(report: ReportDoc): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(pdfSafe(report.title));
  doc.setSubject(pdfSafe(report.subtitle));
  doc.setProducer("TEA");
  doc.setCreator("TEA - Talent Engagement & Analytics");

  const w = new Writer(doc);
  await w.init();

  // Title block.
  w.page.drawRectangle({ x: MARGIN, y: w.y - 4, width: 40, height: 4, color: ACCENT });
  w.y -= 14;
  w.paragraph(report.title, 20, { font: w.bold });
  w.paragraph(report.subtitle, 11, { color: MUTED });
  w.paragraph(report.meta, 8, { color: MUTED });
  w.y -= 6;

  report.blocks.forEach((block, i) => {
    if (block.type === "subheading") {
      // Keep it with the following text lines and first chart/table.
      let need = 40;
      for (let j = i + 1; j < report.blocks.length; j++) {
        const next = report.blocks[j];
        if (next.type === "heading" || next.type === "subheading") break;
        need += estimateHeight(next);
        if (next.type !== "text") break;
      }
      w.ensure(Math.min(need, 320));
    }
    renderBlock(w, block);
  });

  // Footer on every page.
  const pages = doc.getPages();
  pages.forEach((page, i) => {
    const footer = w.truncate(`${report.title} - ${report.subtitle}`, 7, CONTENT_W - 80);
    page.drawText(footer, { x: MARGIN, y: MARGIN - 14, size: 7, font: w.font, color: MUTED });
    const num = `Page ${i + 1} of ${pages.length}`;
    page.drawText(num, { x: PAGE_W - MARGIN - w.font.widthOfTextAtSize(num, 7), y: MARGIN - 14, size: 7, font: w.font, color: MUTED });
  });

  return doc.save();
}

export function pdfResponse(bytes: Uint8Array, filename: string) {
  const safeName = filename.replace(/[–—]/g, "-").replace(/[^\w\- .()]/g, "_");
  return new Response(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${safeName}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
