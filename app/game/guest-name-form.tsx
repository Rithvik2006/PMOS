"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { startGuestSession } from "@/lib/actions/games";

export function GuestNameForm({ maxNameLength }: { maxNameLength: number }) {
  const [error, submit, pending] = useActionState(startGuestSession, null);

  return (
    <Card className="mx-auto w-full max-w-md">
      <CardHeader>
        <CardTitle><h1>Play as a guest</h1></CardTitle>
      </CardHeader>
      <CardContent>
        <form action={submit} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="game-name" className="text-sm font-medium">Your name</label>
            <Input id="game-name" name="name" required maxLength={maxNameLength} autoComplete="nickname" aria-describedby="game-name-help" />
            <p id="game-name-help" className="text-muted-foreground text-sm">
              This name appears in multiplayer games and on guest leaderboards.
            </p>
          </div>
          {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Getting ready…" : "Continue to game"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
