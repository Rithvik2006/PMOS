import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase();
}

// One ranked row — used by both the Leaderboard and Recognitions pages.
// Rank 1 gets a filled/highlighted avatar and a crown; everyone else gets
// a plain muted avatar. `points` is optional so the same row also works for
// the peer-recognition wall (name + subtitle, no score).
export function MemberRow({
  rank,
  name,
  subtitle,
  points,
  photoUrl,
  size = "default",
}: {
  rank: number;
  name: string;
  subtitle: string;
  points: number;
  // A team's own photo (team_building.team_picture_url) — falls back to
  // initials like every other row when a team hasn't set one.
  photoUrl?: string | null;
  size?: "default" | "lg";
}) {
  const highlight = rank === 1;
  return (
    <div className={`flex items-center gap-3 rounded-lg border bg-card ${size === "lg" ? "p-5" : "p-3"}`}>
      <span className="text-muted-foreground w-6 shrink-0 text-sm font-medium">#{rank}</span>
      <div className="relative shrink-0">
        <Avatar size={size === "lg" ? "lg" : "default"}>
          {photoUrl && <AvatarImage src={photoUrl} alt={name} />}
          <AvatarFallback className={highlight ? "bg-amber-500 text-white" : ""}>{initials(name)}</AvatarFallback>
        </Avatar>
        {highlight && <span className="absolute -top-2 -right-1.5 text-sm">👑</span>}
      </div>
      <div className="min-w-0 flex-1">
        <p className={`truncate font-medium ${size === "lg" ? "text-lg" : ""}`}>{name}</p>
        <p className="text-muted-foreground truncate text-xs">{subtitle}</p>
      </div>
      <div className="shrink-0 text-right">
        <p className={`font-semibold ${size === "lg" ? "text-2xl" : "text-lg"}`}>{points}</p>
        <p className="text-destructive text-[10px] font-medium tracking-wide uppercase">Points</p>
      </div>
    </div>
  );
}
