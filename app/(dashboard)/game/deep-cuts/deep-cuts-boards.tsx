"use client";

import { useState } from "react";
import { Flame, Trophy } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { DeepCutsBoards } from "@/lib/games/leaderboards";
import { DEEP_CUTS_MAX_SCORE } from "@/lib/games/deep-cuts";
import { BoardTabs, HideFromLeaderboardsSwitch, RankedList } from "../leaderboard-ui";

type Tab = "today" | "week" | "streaks";

export function DeepCutsStats({ my }: { my: DeepCutsBoards["my"] }) {
  return (
    <Card>
      <CardContent className="p-5">
        <div className="grid grid-cols-4 text-center">
          {[
            { label: "Played", value: my.played },
            { label: "Average", value: my.average },
            { label: "Best score", value: my.bestScore },
            { label: "Streak", value: my.current },
          ].map((s) => (
            <div key={s.label}>
              <p className="text-2xl font-semibold tabular-nums">{s.value}</p>
              <p className="text-muted-foreground text-xs">{s.label}</p>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export function DeepCutsBoardsCard({ boards, hidden }: { boards: DeepCutsBoards; hidden: boolean }) {
  const [tab, setTab] = useState<Tab>("today");
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
        <CardTitle className="flex items-center gap-2">
          <Trophy className="size-5 text-[#F4B400]" />
          Leaderboard
        </CardTitle>
        <HideFromLeaderboardsSwitch hidden={hidden} />
      </CardHeader>
      <CardContent className="space-y-4">
        <BoardTabs
          tabs={[
            { value: "today", label: "Today" },
            { value: "week", label: "This week" },
            { value: "streaks", label: "Streaks" },
          ]}
          value={tab}
          onChange={setTab}
        />
        {tab === "today" && (
          <>
            <p className="text-muted-foreground text-xs">
              Highest score out of {DEEP_CUTS_MAX_SCORE} wins; ties go to whoever finished first. {boards.todayPlayers} played today.
            </p>
            <RankedList rows={boards.today} valueLabel={(r) => `${r.value} pts`} empty="Nobody has finished today's prompts yet." />
          </>
        )}
        {tab === "week" && (
          <>
            <p className="text-muted-foreground text-xs">Every day&apos;s score added up. Resets Monday (IST).</p>
            <RankedList rows={boards.week} valueLabel={(r) => `${r.value} pts`} empty="No points yet this week." />
          </>
        )}
        {tab === "streaks" && (
          <>
            <p className="text-muted-foreground text-xs">Days in a row played. Miss a day and it starts over.</p>
            <RankedList
              rows={boards.streaks}
              valueLabel={(r) => String(r.value)}
              empty="No active streaks yet."
              extra={() => <Flame className="size-4 text-[#FF7043]" />}
            />
          </>
        )}
      </CardContent>
    </Card>
  );
}
