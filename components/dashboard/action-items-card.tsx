import Link from "next/link";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { CheckSquare, ChevronRight } from "lucide-react";
import type { ActionItem } from "@/lib/dashboard-data";

const TONE_CLASS: Record<ActionItem["tone"], string> = {
  destructive: "bg-destructive/10 text-destructive",
  warning: "bg-warning/15 text-warning-foreground dark:text-warning",
  success: "bg-success/10 text-success",
  secondary: "bg-secondary text-secondary-foreground",
};

export function ActionItemsCard({ items }: { items: ActionItem[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <CheckSquare className="size-4" /> Tasks &amp; Action Items
        </CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        {items.length === 0 ? (
          <p className="text-muted-foreground p-6 text-sm">Nothing needs your attention right now.</p>
        ) : (
          <div className="divide-y">
            {items.map((item) => (
              <Link
                key={item.label}
                href={item.href}
                className="hover:bg-accent flex items-center justify-between gap-3 px-4 py-3 text-sm"
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${TONE_CLASS[item.tone]}`}
                  >
                    {item.count}
                  </span>
                  <span>{item.label}</span>
                </div>
                <ChevronRight className="text-muted-foreground size-4 shrink-0" />
              </Link>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
