import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { normalizeMafiaCode } from "@/lib/games/mafia";
import { getMafiaView } from "@/lib/games/mafia-server";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { MafiaTable } from "./mafia-table";

// One Mafia table. The page only ever receives the signed-in player's own
// view of the game; everyone else's cards stay on the server.
export default async function MafiaTablePage({ params }: { params: Promise<{ code: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const code = normalizeMafiaCode((await params).code);
  const view = code ? await getMafiaView(code, user.id) : null;

  return (
    <div className="max-w-6xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Mafia</h1>
          <p className="text-muted-foreground">Keep your card to yourself. Join the call to see and hear the table, talk it out, and vote here.</p>
        </div>
        <Button variant="outline" size="sm" nativeButton={false} render={<Link href="/game/mafia" prefetch={false} />}>
          All tables
        </Button>
      </div>

      {view ? (
        <MafiaTable initial={view} />
      ) : (
        <Card>
          <CardContent className="text-muted-foreground p-6 text-sm">
            There&apos;s no table with that code. It may have been closed; ask the host for a new one.
          </CardContent>
        </Card>
      )}
    </div>
  );
}
