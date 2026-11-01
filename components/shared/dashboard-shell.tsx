"use client";

import { useEffect, useState } from "react";
import { Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SidebarNav } from "@/components/shared/sidebar-nav";
import { PageSearch } from "@/components/shared/page-search";
import { cn } from "@/lib/utils";
import type { NavSection } from "@/lib/nav-config";
import type { ReactNode } from "react";

const STORAGE_KEY = "pmos-sidebar-collapsed";

function SidebarBrand() {
  return (
    <div className="flex h-14 w-60 shrink-0 items-center gap-2 border-b px-4">
      <div className="flex size-7 items-center justify-center border border-border bg-primary/10">
        <span className="label-caps text-primary">T</span>
      </div>
      <div className="flex flex-col leading-none">
        <span className="label-caps text-foreground">TEA_Bengaluru</span>
        <span className="font-mono text-[10px] text-muted-foreground">v1.0.0</span>
      </div>
    </div>
  );
}

export function DashboardShell({
  navSections,
  departmentLabel,
  headerRight,
  children,
}: {
  navSections: NavSection[];
  departmentLabel: string;
  headerRight: ReactNode;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (localStorage.getItem(STORAGE_KEY) === "1") setCollapsed(true);
  }, []);

  // Close the mobile drawer automatically whenever a nav link is followed.
  useEffect(() => {
    if (!mobileOpen) return;
    const nav = document.getElementById("mobile-sidebar-nav");
    const handler = (e: Event) => {
      if ((e.target as HTMLElement)?.closest("a")) setMobileOpen(false);
    };
    nav?.addEventListener("click", handler);
    return () => nav?.removeEventListener("click", handler);
  }, [mobileOpen]);

  function toggle() {
    setCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
      return next;
    });
  }

  return (
    <div className="flex min-h-screen w-full">
      <aside
        className={cn(
          "hidden shrink-0 overflow-hidden border-r bg-sidebar transition-[width] duration-200 md:flex md:flex-col print:!hidden",
          collapsed ? "md:w-0 md:border-r-0" : "w-60",
        )}
      >
        <SidebarBrand />
        <div className="w-60 flex-1 overflow-y-auto p-2">
          <SidebarNav sections={navSections} />
        </div>
        <div className="w-60 border-t p-3">
          <p className="label-caps text-muted-foreground">{departmentLabel}</p>
          <p className="mt-1 text-[10px] text-muted-foreground/60">Made by Rithvik A M</p>
        </div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <div className="relative flex h-full w-64 flex-col bg-sidebar shadow-xl">
            <div className="flex h-14 shrink-0 items-center justify-between border-b px-4">
              <div className="flex items-center gap-2">
                <div className="flex size-7 items-center justify-center border border-border bg-primary/10">
                  <span className="label-caps text-primary">T</span>
                </div>
                <span className="label-caps text-foreground">TEA_Bengaluru</span>
              </div>
              <Button variant="ghost" size="icon" onClick={() => setMobileOpen(false)} aria-label="Close menu">
                <X className="size-4" />
              </Button>
            </div>
            <div id="mobile-sidebar-nav" className="flex-1 overflow-y-auto p-2">
              <SidebarNav sections={navSections} />
            </div>
            <div className="border-t p-3">
              <p className="label-caps text-muted-foreground">{departmentLabel}</p>
              <p className="mt-1 text-[10px] text-muted-foreground/60">Made by Rithvik A M</p>
            </div>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between border-b bg-card px-4 md:px-6 print:!hidden">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
              className="md:hidden"
            >
              <Menu className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={toggle}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="hidden md:inline-flex"
            >
              {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            </Button>
            <span className="label-caps text-foreground md:hidden">TEA</span>
            <PageSearch sections={navSections} />
            <span className="label-caps hidden text-muted-foreground lg:block">SYS.STATUS: OPERATIONAL</span>
          </div>
          <div className="flex items-center gap-2">{headerRight}</div>
        </header>
        <main className="bg-dot-grid flex-1 overflow-y-auto p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}
