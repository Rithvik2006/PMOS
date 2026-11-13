import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { runnerBoards } from "@/lib/games/leaderboards";
import { Button } from "@/components/ui/button";
import { RunnerArena } from "./runner-arena";

// The same game TEA shows when the connection drops, playable any time,
// with weekly / all-time / team leaderboards.
export default async function GamePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const supabase = await createClient();
  const [boards, { data: settings }] = await Promise.all([
    runnerBoards(user),
    supabase.from("game_settings").select("hide_from_leaderboards").eq("user_id", user.id).maybeSingle(),
  ]);

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">AIESEC Runner</h1>
          <p className="text-muted-foreground">
            Help the AIESECer dodge the luggage, passports and planes on the way to their exchange — and beat your SM.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/game/aiesecdle" prefetch={false} />}>
            Play today&apos;s AIESECdle
          </Button>
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/game/deep-cuts" prefetch={false} />}>
            Play today&apos;s Deep Cuts
          </Button>
        </div>
      </div>
      <RunnerArena boards={boards} hidden={!!settings?.hide_from_leaderboards} />
    </div>
  );
}
