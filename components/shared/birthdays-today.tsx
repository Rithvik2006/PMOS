import { Cake } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import type { BirthdayPerson } from "@/lib/birthday";

function initials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

// Dashboard strip listing everyone whose birthday is today (hidden when
// there's nobody).
export function BirthdaysToday({ people }: { people: BirthdayPerson[] }) {
  if (people.length === 0) return null;
  return (
    <div className="border-primary/30 bg-primary/10 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-xl border px-4 py-3">
      <div className="text-primary flex items-center gap-2">
        <Cake className="size-5" />
        <span className="font-heading font-semibold">
          {people.length === 1 ? "Birthday today" : `${people.length} birthdays today`}
        </span>
      </div>
      <ul className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {people.map((p) => (
          <li key={p.key} className="flex items-center gap-2">
            <Avatar className="size-8">
              <AvatarImage src={p.avatarUrl ?? undefined} alt={p.name} className="object-cover" />
              <AvatarFallback className="bg-primary text-primary-foreground text-xs">{initials(p.name)}</AvatarFallback>
            </Avatar>
            <div className="leading-tight">
              <p className="text-sm font-medium">{p.name}</p>
              <p className="text-muted-foreground text-xs">{p.detail}</p>
            </div>
          </li>
        ))}
      </ul>
      <span className="text-muted-foreground ml-auto text-xs">Don&apos;t forget to wish them! 🎉</span>
    </div>
  );
}
