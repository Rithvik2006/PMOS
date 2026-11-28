import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { columnScaleMax, pieSectors, REPORT_COLORS, type ReportBlock, type ReportDoc } from "@/lib/report-doc/types";

// Web rendering of a ReportDoc — the same blocks lib/report-doc/pdf.ts
// draws into the downloadable PDF, so the page and the document match.

const color = (i: number) => REPORT_COLORS[i % REPORT_COLORS.length];
const num = (v: number, suffix = "") => `${Number.isInteger(v) ? v.toLocaleString("en-IN") : v.toFixed(1)}${suffix}`;

function Legend({ series }: { series: string[] }) {
  if (series.length < 2) return null;
  return (
    <div className="text-muted-foreground flex flex-wrap gap-3 text-xs">
      {series.map((s, i) => (
        <span key={s} className="flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded-sm" style={{ background: color(i) }} />
          {s}
        </span>
      ))}
    </div>
  );
}

function Block({ block }: { block: ReportBlock }) {
  switch (block.type) {
    case "heading":
      return <h2 className="border-b pt-4 pb-1 text-lg font-semibold tracking-tight">{block.text}</h2>;
    case "subheading":
      return <h3 className="pt-1 text-sm font-semibold">{block.text}</h3>;
    case "text":
      return <p className={cn("text-sm whitespace-pre-wrap", block.muted && "text-muted-foreground")}>{block.text}</p>;
    case "stats":
      return (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {block.items.map((s) => (
            <Card key={s.label}>
              <CardContent className="space-y-0.5 p-4">
                <p className="text-muted-foreground text-xs uppercase tracking-wide">{s.label}</p>
                <p className="text-2xl font-semibold tabular-nums">{s.value}</p>
                {s.sub && <p className="text-muted-foreground text-xs">{s.sub}</p>}
              </CardContent>
            </Card>
          ))}
        </div>
      );
    case "pie": {
      const sectors = pieSectors(block.slices);
      return <figure className="space-y-3 rounded-lg border bg-card p-4">
        {block.title && <figcaption className="text-sm font-medium">{block.title}</figcaption>}
        <div className="flex flex-col items-center gap-5 sm:flex-row">
          <svg aria-hidden="true" viewBox="0 0 100 100" className="size-36 shrink-0">
            {sectors.map((sector) => <polygon key={sector.label} fill={sector.color} points={sector.points.map((p) => p.join(",")).join(" ")} />)}
          </svg>
          <ul className="w-full space-y-1.5 text-sm">
            {sectors.map((sector) => <li key={sector.label} className="flex items-baseline gap-2">
              <span className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: sector.color }} />
              <span className="flex-1">{sector.label}</span>
              <span className="whitespace-nowrap tabular-nums">{sector.count} · {sector.percent}%</span>
            </li>)}
          </ul>
        </div>
      </figure>;
    }
    case "bars": {
      const max = block.max ?? Math.max(1, ...block.rows.flatMap((r) => r.values.map((v) => v ?? 0)));
      return (
        <Card>
          <CardContent className="space-y-3 p-4">
            {block.title && <p className="text-sm font-medium">{block.title}</p>}
            <Legend series={block.series} />
            {block.rows.length === 0 ? (
              <p className="text-muted-foreground text-sm">No data for this period.</p>
            ) : (
              <div className="space-y-2">
                {block.rows.map((row, ri) => (
                  <div key={ri} className="grid grid-cols-[minmax(0,32%)_1fr_auto] items-center gap-3 text-sm">
                    <span className="truncate" title={row.label}>
                      {row.label}
                    </span>
                    <div className="space-y-1">
                      {row.values.map((v, si) => (
                        <div key={si} className="bg-muted h-2 overflow-hidden rounded-full">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${v && v > 0 ? Math.max(1, Math.min(100, (v / max) * 100)) : 0}%`, background: color(si) }}
                          />
                        </div>
                      ))}
                    </div>
                    <span className="text-muted-foreground min-w-20 text-right text-xs tabular-nums">
                      {block.valueLabels?.[ri] ?? row.values.map((v) => (v === null ? "—" : num(v, block.suffix))).join(" / ")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      );
    }
    case "columns": {
      const max = columnScaleMax(block.values.flat(), block.max);
      return (
        <Card>
          <CardContent className="space-y-3 p-4">
            {block.title && <p className="text-sm font-medium">{block.title}</p>}
            <Legend series={block.series} />
            <div className={cn("flex items-end gap-1 border-b", block.height === "compact" ? "h-24" : "h-40")}>
              {block.categories.map((cat, ci) => (
                <div key={ci} className="flex h-full min-w-0 flex-1 items-end justify-center gap-0.5">
                  {block.series.map((s, si) => {
                    const v = block.values[si]?.[ci] ?? null;
                    return (
                      <div key={s} className="flex h-full w-full max-w-5 flex-col justify-end">
                        {block.series.length === 1 && v !== null && v > 0 && (
                          <span className="text-muted-foreground text-center text-[10px] tabular-nums">{num(v, block.suffix)}</span>
                        )}
                        <div
                          className="w-full rounded-t-sm"
                          style={{ height: `${v && v > 0 ? Math.min(100, (v / max) * 100) : 0}%`, background: color(si) }}
                          title={`${s}: ${v === null ? "—" : num(v, block.suffix)}`}
                        />
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
            <div className="flex gap-1">
              {block.categories.map((cat, ci) => (
                <span key={ci} className="text-muted-foreground min-w-0 flex-1 truncate text-center text-[10px]" title={cat}>
                  {cat}
                </span>
              ))}
            </div>
          </CardContent>
        </Card>
      );
    }
    case "table":
      return (
        <Card>
          <CardContent className="space-y-2 p-0">
            {block.title && <p className="px-4 pt-4 text-sm font-medium">{block.title}</p>}
            {block.rows.length === 0 ? (
              <p className="text-muted-foreground p-4 text-sm">{block.empty ?? "Nothing to show."}</p>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {block.columns.map((c, i) => (
                        <TableHead key={i} className={cn(block.numeric?.includes(i) && "text-right")}>
                          {c}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {block.rows.map((row, ri) => (
                      <TableRow key={ri}>
                        {row.map((cell, ci) => (
                          <TableCell
                            key={ci}
                            className={cn("align-top whitespace-normal", block.numeric?.includes(ci) && "text-right tabular-nums")}
                          >
                            {cell}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      );
    case "list":
      return (
        <div className="space-y-1.5">
          {block.title && <p className="text-sm font-medium">{block.title}</p>}
          <ul className="space-y-1.5">
            {block.items.map((item, i) => (
              <li key={i} className="border-l-2 pl-3 text-sm">
                {item.label && <span className="text-muted-foreground block text-xs">{item.label}</span>}
                {item.text}
              </li>
            ))}
          </ul>
        </div>
      );
  }
}

export function ReportDocBlocks({ blocks }: { blocks: ReportBlock[] }) {
  return (
    <div className="space-y-4">
      {blocks.map((b, i) => (
        <Block key={i} block={b} />
      ))}
    </div>
  );
}

export function ReportDocView({ doc }: { doc: ReportDoc }) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-semibold tracking-tight">{doc.title}</h2>
        <p className="text-muted-foreground">{doc.subtitle}</p>
        <p className="text-muted-foreground text-xs">{doc.meta}</p>
      </div>
      <ReportDocBlocks blocks={doc.blocks} />
    </div>
  );
}
