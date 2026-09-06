"use client";

import { useRouter } from "next/navigation";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

// A segmented Tabs control that navigates on change instead of showing
// panels — used for the Monthly/Quarterly toggle on the public
// Recognitions page. Each option carries its own destination `href` (built
// server-side, in the page) since a function prop can't cross the
// server/client boundary.
export function NavTabs({
  value,
  options,
}: {
  value: string;
  options: { value: string; label: string; href: string }[];
}) {
  const router = useRouter();

  return (
    <Tabs
      value={value}
      onValueChange={(v) => {
        const option = options.find((o) => o.value === v);
        if (option) router.push(option.href);
      }}
    >
      <TabsList>
        {options.map((o) => (
          <TabsTrigger key={o.value} value={o.value}>
            {o.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}
