import Link from "next/link";
import { getGamePlayer, getGameSettings } from "@/lib/games/session";
import { runnerBoards } from "@/lib/games/leaderboards";
import { Button } from "@/components/ui/button";
import { RunnerArena } from "./runner-arena";

// The same game TEA shows when the connection drops, playable any time,
// with weekly / all-time / team leaderboards.
export default async function GamePage() {
  const user = await getGamePlayer();
  if (!user) return null;

  const [boards, settings] = await Promise.all([
    runnerBoards(user),
    getGameSettings(user),
  ]);

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">AIESEC Runner</h1>
          <p className="text-muted-foreground">
            Help the AIESECer dodge the luggage, passports and planes on the way to their exchange.
            {!user.guest && " Can you beat your SM?"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/game/aiesecdle" prefetch={false} />}>
            Play today&apos;s AIESECdle
          </Button>
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/game/deep-cuts" prefetch={false} />}>
            Play today&apos;s Deep Cuts
          </Button>
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/game/mafia" prefetch={false} />}>
            Play Mafia
          </Button>
        </div>
      </div>
      <RunnerArena boards={boards} guest={user.guest} hidden={!!settings?.hide_from_leaderboards} />
    </div>
  );
}
