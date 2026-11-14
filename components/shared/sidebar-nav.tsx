"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Home,
  Calendar,
  Building2,
  Users,
  Users2,
  Network,
  ClipboardList,
  ClipboardCheck,
  UserRound,
  ListChecks,
  IdCard,
  Flag,
  Trophy,
  BarChart3,
  BookOpen,
  Star,
  Award,
  Layers,
  FileText,
  Globe,
  Lightbulb,
  UserCheck,
  History,
  HelpCircle,
  Heart,
  TrendingUp,
  MessagesSquare,
  BookUser,
  Circle,
  Newspaper,
  CalendarRange,
  Briefcase,
  ChartLine,
  Eye,
  Tent,
  Medal,
  Presentation,
  FileChartColumn,
  Grid3x3,
  Gem,
  VenetianMask,
  ChevronRight,
} from "lucide-react";
import type { ComponentType } from "react";
import { cn } from "@/lib/utils";
import type { NavSection } from "@/lib/nav-config";

// Keyed by href — a purely visual/cosmetic lookup, so it lives here in the
// client component rather than on NavItem itself (a lucide icon is a
// component/function, which can't cross the server->client prop boundary
// getNavItems() output takes from the server layout down to this client
// component).
type NavIcon = ComponentType<{ className?: string }>;

// The walking person from the AIESEC logo, as a mask over currentColor so
// it picks up the link's muted/active colour like the lucide icons do.
function AiesecWalkerIcon({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block bg-current", className)}
      style={{
        maskImage: "url(/aiesec-walker-icon.png)",
        WebkitMaskImage: "url(/aiesec-walker-icon.png)",
        maskSize: "contain",
        WebkitMaskSize: "contain",
        maskRepeat: "no-repeat",
        WebkitMaskRepeat: "no-repeat",
        maskPosition: "center",
        WebkitMaskPosition: "center",
      }}
    />
  );
}

const ICONS: Record<string, NavIcon> = {
  "/dashboard": Home,
  "/calendar": Calendar,
  "/organization/departments": Building2,
  "/organization/users": Users,
  "/organization/hierarchy": Network,
  "/vp": Building2,
  "/team-tracker": ClipboardList,
  "/audits": ClipboardCheck,
  "/organization/senior-managers": UserRound,
  "/organization/junior-managers": UserRound,
  "/tasks-to-sm": ListChecks,
  "/my-tasks": ListChecks,
  "/mb-identity": IdCard,
  "/strikes": Flag,
  "/rewards/console": Trophy,
  "/performance-parameters": BarChart3,
  "/pdp": BookOpen,
  "/membership-status": Star,
  "/leadership": Award,
  "/lec-phases": Layers,
  "/lec": FileText,
  "/ixp": Globe,
  "/gcp": Lightbulb,
  "/attendance": UserCheck,
  "/analytics": BarChart3,
  "/activity-log": History,
  "/help": HelpCircle,
  "/profile": UserRound,
  "/sm/team": Users2,
  "/team-building": Heart,
  "/team-pdp": BookOpen,
  "/performance": TrendingUp,
  "/engagement": MessagesSquare,
  "/directory": BookUser,
  "/newsletters/console": Newspaper,
  "/newsletters/submit": Newspaper,
  "/game": AiesecWalkerIcon,
  "/game/aiesecdle": Grid3x3,
  "/game/deep-cuts": Gem,
  "/game/mafia": VenetianMask,
  "/weekly-reports": CalendarRange,
  "/applications": Briefcase,
  "/membership-growth": ChartLine,
  "/organization/pages": Eye,
  "/pdp-tribes": Tent,
  "/pdp-tribes/console": Tent,
  "/team-points": Medal,
  "/gb-meetings": Presentation,
  "/department-reports": FileChartColumn,
};

// Which item is "active": only the most specific match, so /game/aiesecdle
// doesn't also light up /game when both are listed.
export function activeHref(pathname: string, hrefs: string[]): string | null {
  const matching = hrefs.filter((h) => pathname === h || pathname.startsWith(h + "/"));
  return matching.sort((a, b) => b.length - a.length)[0] ?? null;
}

export function navIcon(href: string): NavIcon {
  return ICONS[href] ?? Circle;
}

// One section open at a time: opening a section folds the others. Arriving
// on a page opens the section that holds it; clicking a header opens that
// section instead (or closes it, leaving all folded) until the next page.
export function SidebarNav({ sections }: { sections: NavSection[] }) {
  const pathname = usePathname();
  const visible = sections
    .map((sec) => ({ ...sec, items: sec.items.filter((i) => !i.hiddenInSidebar) }))
    .filter((sec) => sec.items.length > 0);
  const active = activeHref(
    pathname,
    visible.flatMap((s) => s.items.map((i) => i.href)),
  );
  const activeSection = visible.find((s) => s.items.some((i) => i.href === active))?.title ?? null;

  // A header click applies only on the page where it was made; moving to
  // another page falls back to that page's own section.
  const [choice, setChoice] = useState<{ path: string; title: string | null } | null>(null);
  const openTitle = choice && choice.path === pathname ? choice.title : activeSection;
  const isOpen = (title: string) => title === openTitle;
  function toggle(title: string) {
    setChoice({ path: pathname, title: isOpen(title) ? null : title });
  }

  return (
    <nav className="flex flex-col gap-1">
      {visible.map((sec) => {
        const open = isOpen(sec.title);
        const holdsActive = sec.title === activeSection;
        return (
          <div key={sec.title} className="flex flex-col gap-0.5">
            <button
              type="button"
              onClick={() => toggle(sec.title)}
              aria-expanded={open}
              className="label-caps hover:text-foreground flex items-center gap-1.5 px-3 pt-1.5 pb-1 text-left text-[10px] text-muted-foreground/70 transition-colors"
            >
              <ChevronRight className={cn("size-3 shrink-0 transition-transform", open && "rotate-90")} />
              <span className="flex-1">{sec.title}</span>
              {!open && (
                <span className={cn("font-mono text-[9px]", holdsActive ? "text-primary" : "text-muted-foreground/50")}>
                  {sec.items.length}
                </span>
              )}
            </button>
            {open &&
              sec.items.map((item) => {
                const isActive = item.href === active;
                const Icon = navIcon(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "label-caps flex items-center gap-2 border-l-2 px-3 py-2 transition-colors",
                      isActive
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-transparent text-muted-foreground hover:bg-accent hover:text-foreground",
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                    {item.label}
                    {item.archived && (
                      <span className="bg-muted text-muted-foreground ml-auto rounded px-1.5 py-0.5 text-[9px]">
                        Archived
                      </span>
                    )}
                  </Link>
                );
              })}
          </div>
        );
      })}
    </nav>
  );
}
