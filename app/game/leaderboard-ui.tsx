"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { EyeOff, Medal } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { setHideFromLeaderboards } from "@/lib/actions/games";
import { cn } from "@/lib/utils";

// Shared bits of the game leaderboards: a ranked list and the opt-out switch.

export type LeaderRow = {
  userId: string;
  name: string;
  teamLabel: string | null;
  isTeamLeader: boolean;
  isYou: boolean;
  hidden: boolean;
  value: number;
  detail?: string;
  position: number;
};

const MEDALS = ["#F4B400", "#9E9E9E", "#CD7F32"];

export function RankedList({
  rows,
  valueLabel,
  empty,
  extra,
}: {
  rows: LeaderRow[];
  valueLabel: (row: LeaderRow) => string;
  empty: string;
  extra?: (row: LeaderRow) => React.ReactNode;
}) {
  if (rows.length === 0) return <p className="text-muted-foreground py-6 text-center text-sm">{empty}</p>;
  return (
    <ol className="divide-y">
      {rows.map((r, i) => (
        <li
          key={r.userId}
          className={cn(
            "flex items-center gap-3 px-2 py-2.5",
            r.isYou && "bg-primary/10 rounded-md",
            i > 0 && rows[i - 1].position !== r.position - 1 && "border-t-2 border-dashed",
          )}
        >
          <span className="flex w-8 shrink-0 justify-center text-sm font-semibold tabular-nums">
            {r.position <= 3 ? <Medal className="size-5" style={{ color: MEDALS[r.position - 1] }} aria-label={`#${r.position}`} /> : r.position}
          </span>
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 truncate text-sm font-medium">
              {r.name}
              {r.isYou && <span className="text-primary text-xs">(you)</span>}
              {r.isTeamLeader && (
                <span className="bg-muted rounded px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase">SM</span>
              )}
              {r.hidden && <EyeOff className="text-muted-foreground size-3.5" aria-label="Hidden from others" />}
            </p>
            {(r.teamLabel || r.detail) && (
              <p className="text-muted-foreground truncate text-xs">{[r.teamLabel, r.detail].filter(Boolean).join(" · ")}</p>
            )}
          </div>
          {extra?.(r)}
          <span className="shrink-0 font-mono text-sm font-semibold tabular-nums">{valueLabel(r)}</span>
        </li>
      ))}
    </ol>
  );
}

export function HideFromLeaderboardsSwitch({ hidden }: { hidden: boolean }) {
  const [pending, startTransition] = useTransition();
  return (
    <label className="text-muted-foreground flex items-center gap-2 text-xs">
      <Switch
        checked={hidden}
        disabled={pending}
        onCheckedChange={(checked) =>
          startTransition(async () => {
            try {
              await setHideFromLeaderboards(checked);
              toast.success(checked ? "You're hidden from leaderboards" : "You're back on the leaderboards");
            } catch (e) {
              toast.error(e instanceof Error ? e.message : "Couldn't save that");
            }
          })
        }
      />
      Hide me from leaderboards
    </label>
  );
}

export function BoardTabs<T extends string>({
  tabs,
  value,
  onChange,
}: {
  tabs: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div role="tablist" className="bg-muted flex gap-1 rounded-lg p-1">
      {tabs.map((t) => (
        <button
          key={t.value}
          type="button"
          role="tab"
          aria-selected={value === t.value}
          onClick={() => onChange(t.value)}
          className={cn(
            "flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
            value === t.value ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
