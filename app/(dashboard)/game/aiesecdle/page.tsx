import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getAiesecdleState } from "@/lib/games/aiesecdle-server";
import { aiesecdleBoards } from "@/lib/games/leaderboards";
import { AIESECDLE_MAX_GUESSES, puzzleNumber } from "@/lib/games/aiesecdle";
import { Button } from "@/components/ui/button";
import { AiesecdleGame } from "./aiesecdle-game";
import { AiesecdleBoardsCard, AiesecdleStats } from "./aiesecdle-boards";

// A daily Wordle-style word game with AIESEC, travel and Bengaluru words.
// Everyone gets the same word each day (IST); the answer stays on the
// server until you've finished.
export default async function AiesecdlePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const supabase = await createClient();
  const [state, boards, { data: settings }] = await Promise.all([
    getAiesecdleState(user.id),
    aiesecdleBoards(user.id),
    supabase.from("game_settings").select("hide_from_leaderboards").eq("user_id", user.id).maybeSingle(),
  ]);

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">AIESECdle #{puzzleNumber(state.puzzleDate)}</h1>
          <p className="text-muted-foreground">
            Guess today&apos;s {state.length}-letter word in {AIESECDLE_MAX_GUESSES} tries. Green is the right letter in the right
            spot, yellow is in the word but elsewhere. Words come from AIESEC, travel, the global goals and Bengaluru.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/game" prefetch={false} />}>
            AIESEC Runner
          </Button>
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/game/deep-cuts" prefetch={false} />}>
            Deep Cuts
          </Button>
        </div>
      </div>

      <AiesecdleGame key={state.puzzleDate} initial={state} />
      <AiesecdleStats my={boards.my} />
      <AiesecdleBoardsCard boards={boards} hidden={!!settings?.hide_from_leaderboards} />
    </div>
  );
}
