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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ThemeToggle } from "@/components/shared/theme-toggle";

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

export default function RootPage() {
  return (
    <div className="flex min-h-screen w-full flex-col">
      <header className="flex h-16 shrink-0 items-center justify-between border-b px-4 md:px-6">
        <span className="text-lg font-semibold tracking-tight">PMOS</span>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Button render={<Link href="/login" />}>Sign in</Button>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto flex max-w-3xl flex-col items-center gap-4 px-4 py-20 text-center md:py-28">
          <span className="text-sm font-medium text-muted-foreground">
            AIESEC in Bengaluru
          </span>
          <h1 className="text-4xl font-semibold tracking-tight md:text-5xl">
            People Management, all in one place
          </h1>
          <p className="max-w-xl text-balance text-muted-foreground md:text-lg">
            PMOS replaces the spreadsheets with a single system for tracking members,
            teams, audits, and performance — built for how the LC actually runs.
          </p>
          <Button size="lg" className="mt-2" render={<Link href="/login" />}>
            Sign in to PMOS
          </Button>
        </section>

        <section className="mx-auto max-w-5xl px-4 pb-20 md:px-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, description }) => (
              <Card key={title}>
                <CardHeader>
                  <Icon className="mb-2 size-6 text-muted-foreground" />
                  <CardTitle className="text-base">{title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm text-muted-foreground">{description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t px-4 py-6 text-center text-sm text-muted-foreground md:px-6">
        PMOS — People Management Operating System · AIESEC in Bengaluru
      </footer>
    </div>
  );
}
