"use client";

import { useRouter } from "next/navigation";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// A dropdown that navigates on change — used for the period/department
// filters on the public Leaderboard and Recognitions pages. Each option
// carries its own destination `href` (built server-side, in the page) since
// a function prop can't cross the server/client boundary.
export function NavSelect({
  value,
  options,
  className,
}: {
  value: string;
  options: { value: string; label: string; href: string }[];
  className?: string;
}) {
  const router = useRouter();

  return (
    <Select
      value={value}
      onValueChange={(v) => {
        const option = options.find((o) => o.value === v);
        if (option) router.push(option.href);
      }}
    >
      <SelectTrigger className={className ?? "w-56"}>
        <SelectValue>{() => options.find((o) => o.value === value)?.label ?? options[0]?.label}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
