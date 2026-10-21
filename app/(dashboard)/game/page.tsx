import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { Card, CardContent } from "@/components/ui/card";
import { AiesecRunnerGame } from "@/components/shared/offline-game";

// The same game TEA shows when the connection drops, playable any time.
export default async function GamePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">AIESEC Runner</h1>
        <p className="text-muted-foreground">
          Help the AIESECer dodge the luggage, passports and planes on the way to their exchange. It&apos;s the same
          game TEA shows when you lose your internet connection.
        </p>
      </div>

      <Card>
        <CardContent className="space-y-3 p-4">
          <AiesecRunnerGame active />
          <p className="text-muted-foreground text-xs">Space / ↑ or tap to jump · ↓ to duck</p>
        </CardContent>
      </Card>
    </div>
  );
}
