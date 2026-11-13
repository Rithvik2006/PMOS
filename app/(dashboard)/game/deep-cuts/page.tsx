import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getDeepCutsState } from "@/lib/games/deep-cuts-server";
import { deepCutsBoards } from "@/lib/games/leaderboards";
import { deepCutsNumber } from "@/lib/games/deep-cuts";
import { Button } from "@/components/ui/button";
import { DeepCutsGame } from "./deep-cuts-game";
import { DeepCutsBoardsCard, DeepCutsStats } from "./deep-cuts-boards";

// A daily facts game for AIESECers. Everyone gets the same five prompts each day
// (IST); each has several right answers to tap, worth more as you go, and
// a wrong tap can wipe the prompt. Which options are right stays on the
// server until you tap them.
export default async function DeepCutsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const supabase = await createClient();
  const [state, boards, { data: settings }] = await Promise.all([
    getDeepCutsState(user.id),
    deepCutsBoards(user.id),
    supabase.from("game_settings").select("hide_from_leaderboards").eq("user_id", user.id).maybeSingle(),
  ]);

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">AIESEC Deep Cuts #{deepCutsNumber(state.puzzleDate)}</h1>
          <p className="text-muted-foreground">
            Five prompts a day on AIESEC, the LC, the Global Goals, the world, India and leadership. Each has several right answers: tap the ones you know and bank your points before a wrong tap.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/game" prefetch={false} />}>
            AIESEC Runner
          </Button>
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/game/aiesecdle" prefetch={false} />}>
            AIESECdle
          </Button>
        </div>
      </div>

      <DeepCutsGame key={state.puzzleDate} initial={state} />
      <div className="max-w-3xl space-y-6">
        <DeepCutsStats my={boards.my} />
        <DeepCutsBoardsCard boards={boards} hidden={!!settings?.hide_from_leaderboards} />
      </div>
    </div>
  );
}
