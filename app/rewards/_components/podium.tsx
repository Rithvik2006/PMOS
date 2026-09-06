import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { initials } from "./member-row";
import type { LeaderboardMember } from "@/lib/rewards-public-data";

// Step colors/heights per podium place — #1 tallest and brightest, #2/#3
// shorter, matching a physical medal podium.
const STEP: Record<1 | 2 | 3, { height: number; className: string }> = {
  1: { height: 150, className: "bg-gradient-to-b from-amber-400 to-orange-500 text-white" },
  2: { height: 100, className: "bg-gradient-to-b from-slate-300 to-slate-400 text-slate-700" },
  3: { height: 80, className: "bg-gradient-to-b from-orange-300 to-orange-400 text-orange-900" },
};

function PodiumColumn({ place, member }: { place: 1 | 2 | 3; member: LeaderboardMember }) {
  const step = STEP[place];
  return (
    <div className="flex w-full max-w-[180px] flex-1 flex-col items-center">
      <Avatar size="lg">
        {member.photo_url && <AvatarImage src={member.photo_url} alt={member.full_name} />}
        <AvatarFallback>{initials(member.full_name)}</AvatarFallback>
      </Avatar>
      <p className="mt-2 truncate text-center font-medium">{member.full_name}</p>
      <p className="text-muted-foreground truncate text-xs">{member.department_name ?? "—"}</p>
      <p className="text-sm font-semibold">{member.total_points} pts</p>
      <div
        className={`mt-3 flex w-full items-center justify-center rounded-md text-sm font-semibold ${step.className}`}
        style={{ height: step.height }}
      >
        #{place}
      </div>
    </div>
  );
}

// The top-3 "step" podium at the top of the public Recognitions page — #2
// on the left, #1 (tallest) in the middle, #3 on the right. Renders however
// many of the top 3 places actually have someone in them.
export function Podium({ top3 }: { top3: LeaderboardMember[] }) {
  if (top3.length === 0) return null;
  return (
    <div className="flex items-end justify-center gap-4 py-2">
      {top3[1] && <PodiumColumn place={2} member={top3[1]} />}
      {top3[0] && <PodiumColumn place={1} member={top3[0]} />}
      {top3[2] && <PodiumColumn place={3} member={top3[2]} />}
    </div>
  );
}
