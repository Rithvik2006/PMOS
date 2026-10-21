import type { ReportBlock, ReportDoc } from "@/lib/report-doc/types";

// A presentation built from report content: one idea per slide, so a
// presenter can talk through the general picture and then each team in
// turn. Rendered into the Roohafza template by lib/report-ppt/pptx.ts.

export type DeckSlide =
  // Title-style slide (template's cover design): big Samarkan title.
  | { kind: "divider"; title: string; subtitle?: string; detail?: string }
  // Content slide (template's inner design): Samarkan category at the top,
  // a heading line, an optional caption, and one body block.
  | {
      kind: "content";
      category: string;
      heading?: string;
      caption?: string;
      block?: ReportBlock;
      // Remarks shown on the same slide: beside the chart when there is a
      // block, otherwise across the whole body. Never split across slides —
      // the text shrinks (and goes to two columns) to fit.
      notes?: { title?: string; items: { label?: string; text: string }[] };
    };

export type Deck = {
  fileTitle: string;
  cover: { title: string; subtitle: string; detail: string };
  slides: DeckSlide[];
};

// ---- Pagination: how much of a block fits on one slide ----

const MAX_BAR_ROWS = 6;
const MAX_STATS = 8;
const MAX_TABLE_ROWS = 8;
const TABLE_LINE_BUDGET = 8; // estimated wrapped text lines per table slide
const LIST_CHAR_BUDGET = 420;
const MAX_LIST_ITEMS = 4;
const TEXT_CHAR_BUDGET = 620;

// Splits into the fewest pages of at most `size`, balanced (7 rows at 6
// per page -> 4 + 3, not 6 + 1).
function chunk<T>(items: T[], size: number): T[][] {
  if (items.length === 0) return [[]];
  const pages = Math.ceil(items.length / size);
  const per = Math.ceil(items.length / pages);
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += per) out.push(items.slice(i, i + per));
  return out;
}

// Splits items into pages so each page's summed cost stays within budget.
function pageByCost<T>(items: T[], cost: (item: T) => number, budget: number, maxItems: number): T[][] {
  const pages: T[][] = [];
  let page: T[] = [];
  let used = 0;
  for (const item of items) {
    const c = cost(item);
    if (page.length > 0 && (used + c > budget || page.length >= maxItems)) {
      pages.push(page);
      page = [];
      used = 0;
    }
    page.push(item);
    used += c;
  }
  if (page.length || pages.length === 0) pages.push(page);
  // Rebalance so the last page isn't a lonely leftover.
  if (pages.length > 1 && maxItems > 1) {
    const per = Math.ceil(items.length / pages.length);
    if (per < maxItems) {
      const rebalanced = pageByCost(items, cost, budget, per);
      if (rebalanced.length === pages.length) return rebalanced;
    }
  }
  return pages;
}

function splitText(text: string): string[] {
  if (text.length <= TEXT_CHAR_BUDGET) return [text];
  const sentences = text.match(/[^.!?\n]+[.!?]*\s*/g) ?? [text];
  const pages: string[] = [];
  let current = "";
  for (const s of sentences) {
    if (current && current.length + s.length > TEXT_CHAR_BUDGET) {
      pages.push(current.trim());
      current = "";
    }
    current += s;
  }
  if (current.trim()) pages.push(current.trim());
  return pages;
}

// Relative column widths for a slide table: proportional to the longest
// text in each column, clamped (numbers stay narrow).
export function tableColumnWeights(columns: string[], rows: string[][], numeric: number[]) {
  return columns.map((c, i) => {
    const longest = Math.max(c.length, ...rows.map((r) => (r[i] ?? "").length));
    // Never narrower than the header word plus padding, so short columns
    // like "Answer" don't break mid-word.
    const floor = Math.max(8, Math.ceil(c.length * 1.4) + 4);
    return Math.min(Math.max(longest, floor), numeric.includes(i) ? Math.max(16, floor) : 60);
  });
}

export function paginateBlock(block: ReportBlock): ReportBlock[] {
  switch (block.type) {
    case "bars": {
      if (block.rows.length <= MAX_BAR_ROWS) return [block];
      const rowPages = chunk(block.rows.map((r, i) => ({ r, i })), MAX_BAR_ROWS);
      return rowPages.map((page) => ({
        ...block,
        rows: page.map((p) => p.r),
        valueLabels: block.valueLabels ? page.map((p) => block.valueLabels![p.i]) : undefined,
        // Keep one scale across pages so bars stay comparable.
        max: block.max ?? Math.max(1, ...block.rows.flatMap((r) => r.values.map((v) => v ?? 0))),
      }));
    }
    case "stats":
      return chunk(block.items, MAX_STATS).map((items) => ({ ...block, items }));
    case "table": {
      // Same column-width rule as the slide table, so the wrap estimate
      // matches what PowerPoint will draw (~1300pt wide, 22pt text).
      const widths = tableColumnWeights(block.columns, block.rows, block.numeric ?? []);
      const total = widths.reduce((s, v) => s + v, 0);
      const charsPerLine = widths.map((v) => Math.max(4, ((v / total) * 1300 - 18) / (22 * 0.52)));
      const cost = (row: string[]) =>
        Math.max(1, ...row.map((cell, i) => Math.ceil((cell ?? "").length / charsPerLine[i])));
      return pageByCost(block.rows, cost, TABLE_LINE_BUDGET, MAX_TABLE_ROWS).map((rows) => ({ ...block, rows }));
    }
    case "list": {
      const cost = (item: { label?: string; text: string }) => item.text.length + (item.label ? 40 : 0) + 60;
      return pageByCost(block.items, cost, LIST_CHAR_BUDGET, MAX_LIST_ITEMS).map((items) => ({ ...block, items }));
    }
    case "text":
      return splitText(block.text).map((text) => ({ ...block, text }));
    default:
      return [block];
  }
}

// Adds content slides for one block, continuing onto extra slides as needed.
export function pushBlockSlides(
  slides: DeckSlide[],
  slide: { category: string; heading?: string; caption?: string },
  block: ReportBlock,
) {
  const pages = paginateBlock(block);
  pages.forEach((page, i) => {
    const heading = slide.heading ?? ("title" in page ? page.title : undefined);
    slides.push({
      kind: "content",
      category: slide.category,
      heading: pages.length > 1 && i > 0 && heading ? `${heading} (continued)` : heading,
      caption: i === 0 ? slide.caption : undefined,
      block: "title" in page ? ({ ...page, title: undefined } as ReportBlock) : page,
    });
  });
}

// Turns a ReportDoc into slides: each heading becomes the slide category,
// each chart/table/stat group its own slide, with the subheading or block
// title as the slide heading and any explanatory text as the caption.
export function docToSlides(doc: ReportDoc): DeckSlide[] {
  const slides: DeckSlide[] = [];
  let category = doc.title;
  let heading: string | undefined;
  let caption: string | undefined;

  const flushCaption = () => {
    if (caption) pushBlockSlides(slides, { category, heading }, { type: "text", text: caption });
    caption = undefined;
  };

  for (const block of doc.blocks) {
    if (block.type === "heading") {
      flushCaption();
      category = block.text;
      heading = undefined;
    } else if (block.type === "subheading") {
      flushCaption();
      heading = block.text;
    } else if (block.type === "text") {
      caption = caption ? `${caption} ${block.text}` : block.text;
    } else {
      const title = "title" in block ? block.title : undefined;
      pushBlockSlides(slides, { category, heading: title ?? heading, caption }, block);
      caption = undefined;
    }
  }
  flushCaption();
  return slides;
}
