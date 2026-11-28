import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import {
  MAFIA_MAX_PLAYERS,
  MAFIA_MIN_PLAYERS,
  MAFIA_ROLES,
  type MafiaRole,
} from "@/lib/games/mafia";
import { Button } from "@/components/ui/button";
import { MafiaDoor } from "./mafia-door";
import { listOpenMafiaRooms } from "@/lib/games/mafia-server";
import { MafiaAvatar, type MafiaMood } from "./mafia-avatar";
import "./mafia.css";

const ROLE_ORDER: MafiaRole[] = [
  "mafia",
  "detective",
  "doctor",
  "jester",
  "villager",
];

// The cast on the poster: who is at the table tonight.
const CAST: { seed: string; role: MafiaRole | null; mood: MafiaMood }[] = [
  { seed: "poster-asha", role: null, mood: "asleep" },
  { seed: "poster-kabir", role: "detective", mood: "awake" },
  { seed: "poster-meera", role: null, mood: "worried" },
  { seed: "poster-don", role: "mafia", mood: "awake" },
  { seed: "poster-zoya", role: "doctor", mood: "happy" },
  { seed: "poster-ghost", role: null, mood: "ghost" },
  { seed: "poster-jay", role: "jester", mood: "happy" },
];

// Mafia: a live party game. One person opens a table and shares its code;
// everyone who joins is dealt a secret card and the table plays nights
// (the Mafia, Doctor and Detective act) and days (talk, then vote).
export default async function MafiaPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const rooms = await listOpenMafiaRooms();

  return (
    <div className="max-w-5xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Mafia</h1>
          <p className="text-muted-foreground">
            A live game for {MAFIA_MIN_PLAYERS} to {MAFIA_MAX_PLAYERS} people,
            best played on a call or in the same room. A few of you are secretly
            the Mafia. The rest have to work out who before it&apos;s too late.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href="/game" prefetch={false} />}
          >
            AIESEC Runner
          </Button>
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href="/game/aiesecdle" prefetch={false} />}
          >
            AIESECdle
          </Button>
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href="/game/deep-cuts" prefetch={false} />}
          >
            Deep Cuts
          </Button>
        </div>
      </div>

      <div
        className="border-foreground/80 relative overflow-hidden border-2 px-4 pt-6 text-white shadow-[6px_6px_0_0_var(--color-primary)]"
        style={{
          background:
            "linear-gradient(180deg, #060A1E 0%, #131C44 55%, #1E2B5E 100%)",
        }}
      >
        {Array.from({ length: 18 }, (_, i) => (
          <span
            key={i}
            className="mafia-twinkle absolute size-0.5 rounded-full bg-white"
            style={{
              left: `${(i * 37 + 11) % 100}%`,
              top: `${(i * 23 + 5) % 50}%`,
              animationDelay: `${(i % 7) * 0.35}s`,
            }}
          />
        ))}
        <p className="relative text-center font-mono text-2xl font-black tracking-[0.15em] uppercase sm:text-4xl">
          Someone here is lying.
        </p>
        <p className="relative mt-1 text-center text-sm text-white/75">
          Sleep, wake, accuse, vote. Find the Mafia before they outnumber you.
        </p>
        <div className="relative mx-auto mt-4 flex max-w-2xl items-end justify-center">
          {CAST.map((c, i) => (
            <span
              key={c.seed}
              className="mafia-bob -mx-1 block w-[15%] min-w-12"
              style={{ animationDelay: `${i * -0.45}s` }}
            >
              <MafiaAvatar
                seed={c.seed}
                role={c.role}
                mood={c.mood}
                className="w-full"
              />
            </span>
          ))}
        </div>
      </div>

      <MafiaDoor rooms={rooms} />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <h2 className="font-mono text-[11px] tracking-[0.2em] uppercase">
            How a game goes
          </h2>
          <ol className="text-muted-foreground list-decimal space-y-2 pl-5 text-sm">
            <li>
              Open a table and share the code. Once {MAFIA_MIN_PLAYERS} or more
              have joined, the host deals the cards.
            </li>
            <li>
              <b className="text-foreground">Night.</b> The Mafia pick someone
              to remove, the Doctor protects one player and the Detective
              investigates one. Everyone else waits.
            </li>
            <li>
              <b className="text-foreground">Day.</b> The town learns what
              happened and talks it over. Accuse, defend, bluff.
            </li>
            <li>
              <b className="text-foreground">Vote.</b> Whoever gets the most
              votes is out and their card is shown. A tie means nobody goes.
            </li>
            <li>
              The town wins when every Mafia member is out. The Mafia win when
              they are as many as everyone else.
            </li>
            <li>
              Players who are out become ghosts: they see every card and get a
              chat of their own, but can&apos;t tell the living.
            </li>
          </ol>
        </section>

        <section className="space-y-3">
          <h2 className="font-mono text-[11px] tracking-[0.2em] uppercase">
            The cards
          </h2>
          <ul className="space-y-2">
            {ROLE_ORDER.map((role) => (
              <li
                key={role}
                className="border-foreground/80 bg-card flex items-center gap-3 border-2 px-3 py-2"
              >
                <span className="bg-muted block w-14 shrink-0 overflow-hidden rounded-full">
                  <MafiaAvatar
                    seed={`card-${role}`}
                    role={role}
                    mood="happy"
                    className="h-[118%] w-full"
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-mono text-sm font-semibold tracking-wider uppercase">
                      {MAFIA_ROLES[role].label}
                    </span>
                    <span className="text-muted-foreground font-mono text-[11px] tracking-[0.15em] uppercase">
                      {MAFIA_ROLES[role].side}
                      {role === "jester" && " · 8+ players"}
                    </span>
                  </p>
                  <p className="text-muted-foreground mt-1 text-sm">
                    {MAFIA_ROLES[role].blurb}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
