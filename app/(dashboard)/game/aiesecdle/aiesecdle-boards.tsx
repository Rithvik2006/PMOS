"use client";

import { useState } from "react";
import { Flame, Trophy } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { AiesecdleBoards } from "@/lib/games/leaderboards";
import { BoardTabs, HideFromLeaderboardsSwitch, RankedList } from "../leaderboard-ui";

type Tab = "today" | "week" | "streaks";

export function AiesecdleStats({ my }: { my: AiesecdleBoards["my"] }) {
  const max = Math.max(1, ...my.distribution);
  const winPct = my.played ? Math.round((my.won / my.played) * 100) : 0;
  return (
    <Card>
      <CardContent className="space-y-4 p-5">
        <div className="grid grid-cols-4 text-center">
          {[
            { label: "Played", value: my.played },
            { label: "Win %", value: winPct },
            { label: "Streak", value: my.current },
            { label: "Best streak", value: my.best },
          ].map((s) => (
            <div key={s.label}>
              <p className="text-2xl font-semibold tabular-nums">{s.value}</p>
              <p className="text-muted-foreground text-xs">{s.label}</p>
            </div>
          ))}
        </div>
        <div className="space-y-1">
          <p className="text-muted-foreground text-xs font-medium">Guess distribution</p>
          {my.distribution.map((n, i) => (
            <div key={i} className="flex items-center gap-2 text-xs">
              <span className="w-3 tabular-nums">{i + 1}</span>
              <div
                className="flex h-5 min-w-6 items-center justify-end rounded-sm bg-[#0F9D58] px-1.5 font-semibold text-white tabular-nums"
                style={{ width: `${(n / max) * 100}%` }}
              >
                {n}
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export function AiesecdleBoardsCard({ boards, hidden }: { boards: AiesecdleBoards; hidden: boolean }) {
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
              Fewest guesses wins; ties go to whoever solved it first. {boards.todayPlayers} played today.
            </p>
            <RankedList rows={boards.today} valueLabel={(r) => r.detail ?? String(r.value)} empty="Nobody has solved today's word yet." />
          </>
        )}
        {tab === "week" && (
          <>
            <p className="text-muted-foreground text-xs">6 points for solving in one guess, down to 1 point for six. Resets Monday (IST).</p>
            <RankedList rows={boards.week} valueLabel={(r) => `${r.value} pts`} empty="No points yet this week." />
          </>
        )}
        {tab === "streaks" && (
          <>
            <p className="text-muted-foreground text-xs">Days in a row solved. Miss a day and it starts over.</p>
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
