import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { MAFIA_MAX_PLAYERS, MAFIA_MIN_PLAYERS, MAFIA_ROLES, type MafiaRole } from "@/lib/games/mafia";
import { Button } from "@/components/ui/button";
import { MafiaDoor } from "./mafia-door";

const ROLE_ORDER: MafiaRole[] = ["mafia", "detective", "doctor", "jester", "villager"];

// Mafia: a live party game. One person opens a table and shares its code;
// everyone who joins is dealt a secret card and the table plays nights
// (the Mafia, Doctor and Detective act) and days (talk, then vote).
export default async function MafiaPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Mafia</h1>
          <p className="text-muted-foreground">
            A live game for {MAFIA_MIN_PLAYERS} to {MAFIA_MAX_PLAYERS} people, best played on a call or in the same room. A few of you are
            secretly the Mafia. The rest have to work out who before it&apos;s too late.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/game" prefetch={false} />}>
            AIESEC Runner
          </Button>
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/game/aiesecdle" prefetch={false} />}>
            AIESECdle
          </Button>
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/game/deep-cuts" prefetch={false} />}>
            Deep Cuts
          </Button>
        </div>
      </div>

      <MafiaDoor />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <h2 className="font-mono text-[11px] tracking-[0.2em] uppercase">How a game goes</h2>
          <ol className="text-muted-foreground list-decimal space-y-2 pl-5 text-sm">
            <li>Open a table and share the code. Once {MAFIA_MIN_PLAYERS} or more have joined, the host deals the cards.</li>
            <li>
              <b className="text-foreground">Night.</b> The Mafia pick someone to remove, the Doctor protects one player and the Detective
              investigates one. Everyone else waits.
            </li>
            <li>
              <b className="text-foreground">Day.</b> The town learns what happened and talks it over. Accuse, defend, bluff.
            </li>
            <li>
              <b className="text-foreground">Vote.</b> Whoever gets the most votes is out and their card is shown. A tie means nobody goes.
            </li>
            <li>The town wins when every Mafia member is out. The Mafia win when they are as many as everyone else.</li>
            <li>Players who are out become ghosts: they see every card and get a chat of their own, but can&apos;t tell the living.</li>
          </ol>
        </section>

        <section className="space-y-3">
          <h2 className="font-mono text-[11px] tracking-[0.2em] uppercase">The cards</h2>
          <ul className="space-y-2">
            {ROLE_ORDER.map((role) => (
              <li key={role} className="border-foreground/80 bg-card border-2 px-3 py-2">
                <p className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-mono text-sm font-semibold tracking-wider uppercase">{MAFIA_ROLES[role].label}</span>
                  <span className="text-muted-foreground font-mono text-[11px] tracking-[0.15em] uppercase">
                    {MAFIA_ROLES[role].side}
                    {role === "jester" && " · 8+ players"}
                  </span>
                </p>
                <p className="text-muted-foreground mt-1 text-sm">{MAFIA_ROLES[role].blurb}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
