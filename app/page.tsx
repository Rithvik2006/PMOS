import Link from "next/link";
import {
  Users,
  ClipboardCheck,
  BarChart3,
  ShieldCheck,
  Building2,
  ListChecks,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { ThemeToggle } from "@/components/shared/theme-toggle";
import { GiftReveal } from "@/components/shared/gift-reveal";

const FEATURES = [
  {
    icon: Building2,
    title: "Org hierarchy, done right",
    description:
      "Departments, roles, and reporting lines for Administrators, LCP, VPs, PM Managers, and Senior Managers — with permissions enforced at the data layer.",
  },
  {
    icon: Users,
    title: "Team tracking, end to end",
    description:
      "PDPs, weekly performance, engagement meetings, and attendance for every Junior Manager, kept in one place instead of forty spreadsheets.",
  },
  {
    icon: ClipboardCheck,
    title: "Monthly audits",
    description:
      "Configurable audit cycles with completion checklists, review workflows, and a correction window before results are released.",
  },
  {
    icon: BarChart3,
    title: "Analytics that update themselves",
    description:
      "Org-wide and department-level dashboards for target-vs-achieved, efficiency, and engagement — always current, never manually compiled.",
  },
  {
    icon: ListChecks,
    title: "Tasks & targets",
    description:
      "Leadership can assign tasks and targets to Senior Managers directly, monthly or weekly, with visibility into what's done.",
  },
  {
    icon: ShieldCheck,
    title: "A single source of truth",
    description:
      "Every change is logged with who, when, and why — audit history and version tracking built in, not bolted on.",
  },
];

export default async function RootPage({
  searchParams,
}: {
  searchParams: Promise<{ gift?: string }>;
}) {
  // "/" always redirects a signed-in user to /dashboard (see proxy.ts), so
  // gating this by login would make it permanently unreachable for the
  // person meant to use it. A query param instead: visit /?gift=1 (logged
  // out, e.g. an incognito tab) to see the trigger button for the demo
  // video — regular visitors to "/" never see it.
  const { gift } = await searchParams;
  const canTriggerGift = gift === "1";

  return (
    <GiftReveal canTrigger={canTriggerGift}>
      <div className="bg-dot-grid flex min-h-screen w-full flex-col">
        <header className="bg-background/80 flex shrink-0 flex-wrap items-center justify-between gap-x-2 gap-y-2 border-b px-4 py-2 backdrop-blur md:min-h-14 md:px-6">
          <div className="flex items-center gap-2">
            <div className="flex size-7 items-center justify-center border border-border bg-primary/10">
              <span className="label-caps text-primary">T</span>
            </div>
            <span className="label-caps text-foreground">TEA_Bengaluru</span>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <ThemeToggle />
            <Button variant="outline" nativeButton={false} render={<Link href="/rewards" />}>
              Rewards &amp; Recognition
            </Button>
            <Button variant="outline" nativeButton={false} render={<Link href="/newsletters" />}>
              Newsletters
            </Button>
            <Button variant="outline" nativeButton={false} render={<Link href="/game" />}>
              Play games
            </Button>
            <Button nativeButton={false} render={<Link href="/login" />}>Sign in</Button>
          </div>
        </header>

        <main className="flex-1">
          <section className="mx-auto flex max-w-3xl flex-col items-center gap-4 px-4 py-20 text-center md:py-28">
            <span className="label-caps text-primary">AIESEC in Bengaluru</span>
            <h1 className="text-4xl font-semibold tracking-tight md:text-5xl">
              People Management, all in one place
            </h1>
            <p className="max-w-xl text-balance text-muted-foreground md:text-lg">
              TEA replaces the spreadsheets with a single system for tracking members,
              teams, audits, and performance — built for how the LC actually runs.
            </p>
            <Button size="lg" className="mt-2" nativeButton={false} render={<Link href="/login" />}>
              Sign in to TEA
            </Button>
          </section>

          <section className="mx-auto max-w-5xl px-4 pb-20 md:px-6">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(({ icon: Icon, title, description }) => (
                <Card key={title} className="bg-card/80 gap-3 p-4">
                  <div className="flex size-8 items-center justify-center border border-border bg-primary/10">
                    <Icon className="size-4 text-primary" />
                  </div>
                  <CardTitle className="text-base">{title}</CardTitle>
                  <p className="text-sm text-muted-foreground">{description}</p>
                </Card>
              ))}
            </div>
          </section>
        </main>

        <footer className="label-caps space-y-1 border-t px-4 py-6 text-center text-muted-foreground md:px-6">
          <p>TEA — Talent Engagement &amp; Analytics · AIESEC in Bengaluru</p>
          <p className="text-[10px] opacity-60">Made by Rithvik A M</p>
        </footer>
      </div>
    </GiftReveal>
  );
}
