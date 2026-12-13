"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Swords, Trophy } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AiesecRunnerGame } from "@/components/shared/offline-game";
import { finishRunnerRun, startRunnerRun } from "@/lib/actions/games";
import type { RunnerBoards } from "@/lib/games/leaderboards";
import { BoardTabs, HideFromLeaderboardsSwitch, RankedList } from "./leaderboard-ui";

type Tab = "week" | "all" | "team" | "teams";

export function RunnerArena({ boards, hidden, guest }: { boards: RunnerBoards; hidden: boolean; guest: boolean }) {
  const router = useRouter();
  const runRef = useRef<Promise<string | null> | null>(null);
  const [tab, setTab] = useState<Tab>("week");
  const [lastResult, setLastResult] = useState<string | null>(null);

  const onRunStart = useCallback(() => {
    runRef.current = startRunnerRun().catch(() => null);
  }, []);

  const onGameOver = useCallback(
    (score: number) => {
      const run = runRef.current;
      runRef.current = null;
      if (!run) return;
      void run.then(async (id) => {
        if (!id) return;
        try {
          const { accepted } = await finishRunnerRun(id, score);
          if (!accepted) return;
          if (score > boards.myBestAllTime && score > 0) {
            setLastResult(`New personal best: ${score}!`);
            toast.success(`New personal best: ${score}`);
          } else if (score > boards.myBestWeek && score > 0) {
            setLastResult(`New best this week: ${score}`);
          } else setLastResult(null);
          router.refresh();
        } catch {
          // Offline or signed out: the run just doesn't count.
        }
      });
    },
    [boards.myBestAllTime, boards.myBestWeek, router],
  );

  const tabs: { value: Tab; label: string }[] = [
    { value: "week", label: "This week" },
    { value: "all", label: "All time" },
    ...(boards.myTeam ? [{ value: "team" as const, label: "My team" }] : []),
    ...(!guest ? [{ value: "teams" as const, label: "Teams" }] : []),
  ];

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-3 p-4">
          <AiesecRunnerGame active initialHighScore={boards.myBestAllTime} onRunStart={onRunStart} onGameOver={onGameOver} />
          <div className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>Space / ↑ or tap to jump · ↓ to duck</span>
            <span>
              Your best: <b className="text-foreground font-mono">{boards.myBestAllTime}</b> all time ·{" "}
              <b className="text-foreground font-mono">{boards.myBestWeek}</b> this week
            </span>
          </div>
          {lastResult && <p className="text-primary text-sm font-medium">{lastResult}</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2">
            <Trophy className="size-5 text-[#F4B400]" />
            Leaderboard
          </CardTitle>
          <HideFromLeaderboardsSwitch hidden={hidden} />
        </CardHeader>
        <CardContent className="space-y-4">
          <BoardTabs tabs={tabs} value={tab} onChange={setTab} />
          {tab === "week" && (
            <>
              <p className="text-muted-foreground text-xs">Best score per person since Monday (IST). Resets every week.</p>
              <RankedList rows={boards.weekly} valueLabel={(r) => String(r.value)} empty="No runs yet this week — be the first!" />
            </>
          )}
          {tab === "all" && <RankedList rows={boards.allTime} valueLabel={(r) => String(r.value)} empty="No runs yet." />}
          {tab === "team" && boards.myTeam && <MyTeam team={boards.myTeam} />}
          {tab === "teams" && <Teams teams={boards.teams} />}
        </CardContent>
      </Card>
    </div>
  );
}

function MyTeam({ team }: { team: NonNullable<RunnerBoards["myTeam"]> }) {
  const you = team.rows.find((r) => r.isYou);
  const youAreSm = you?.isTeamLeader;
  const beaten = team.smBest === null ? 0 : team.rows.filter((r) => !r.isTeamLeader && r.value > team.smBest!).length;
  let banner: string;
  if (team.smBest === null) banner = `${team.leaderName} hasn't played yet — the SM's spot is up for grabs.`;
  else if (youAreSm)
    banner = beaten === 0 ? `You lead your team with ${team.smBest}. Defend it!` : `${beaten} of your JMs ${beaten === 1 ? "has" : "have"} beaten you. Time to run.`;
  else if (!you) banner = `${team.leaderName}'s best is ${team.smBest}. Play a run to join the battle.`;
  else if (you.value > team.smBest) banner = `You've beaten your SM (${team.smBest})! 🎉`;
  else banner = `${team.leaderName}'s best is ${team.smBest} — you need ${team.smBest - you.value + 1} more to beat your SM.`;

  return (
    <div className="space-y-3">
      <div className="bg-muted/60 flex items-start gap-2 rounded-md px-3 py-2.5 text-sm">
        <Swords className="text-primary mt-0.5 size-4 shrink-0" />
        <div>
          <p className="font-medium">{team.label}</p>
          <p className="text-muted-foreground">{banner}</p>
        </div>
      </div>
      <RankedList
        rows={team.rows}
        valueLabel={(r) => String(r.value)}
        empty="Nobody on your team has played yet."
        extra={(r) => <span className="text-muted-foreground w-20 text-right text-xs tabular-nums">week {(r as { week?: number }).week ?? 0}</span>}
      />
    </div>
  );
}

function Teams({ teams }: { teams: RunnerBoards["teams"] }) {
  if (teams.length === 0) return <p className="text-muted-foreground py-6 text-center text-sm">No team has played yet.</p>;
  return (
    <div className="space-y-2">
      <p className="text-muted-foreground text-xs">Each Senior Manager against their own Junior Managers (all-time bests).</p>
      <ul className="divide-y">
        {teams.map((t) => {
          const jmLeads = t.topJm && (t.smBest === null || t.topJm.score > t.smBest);
          return (
            <li key={t.teamId} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 px-2 py-2.5 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium">{t.label}</p>
                <p className="text-muted-foreground truncate text-xs">
                  SM {t.leaderName}: <span className="font-mono">{t.smBest ?? "—"}</span>
                  {" · "}
                  Top JM {t.topJm ? `${t.topJm.name}: ` : ""}
                  <span className="font-mono">{t.topJm?.score ?? "—"}</span>
                </p>
              </div>
              <span
                className={
                  jmLeads
                    ? "rounded-full bg-[#0F9D58]/15 px-2.5 py-0.5 text-xs font-medium text-[#0F9D58]"
                    : "bg-muted rounded-full px-2.5 py-0.5 text-xs font-medium"
                }
              >
                {t.smBest === null ? "SM yet to play" : jmLeads ? `JMs lead · ${t.jmsAheadOfSm} beat SM` : "SM leads"}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
