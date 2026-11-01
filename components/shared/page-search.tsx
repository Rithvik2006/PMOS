"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { navIcon } from "@/components/shared/sidebar-nav";
import { cn } from "@/lib/utils";
import type { NavSection } from "@/lib/nav-config";

// Jump to any page by typing (Ctrl+K / ⌘K, or the search button in the top
// bar). Covers every page this person can open — including ones kept out of
// the sidebar, like Help, Profile and AIESECdle.
export function PageSearch({ sections }: { sections: NavSection[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  const pages = useMemo(
    () => sections.flatMap((s) => s.items.map((i) => ({ ...i, section: s.title }))),
    [sections],
  );
  const q = query.trim().toLowerCase();
  // Label matches first (starts-with before contains), then section matches.
  const results = q
    ? pages
        .map((p) => {
          const label = p.label.toLowerCase();
          const score = label.startsWith(q) ? 0 : label.includes(q) ? 1 : p.section.toLowerCase().includes(q) ? 2 : -1;
          return { p, score };
        })
        .filter((r) => r.score >= 0)
        .sort((a, b) => a.score - b.score)
        .map((r) => r.p)
    : pages;

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${index}"]`)?.scrollIntoView({ block: "nearest" });
  }, [index]);

  function go(href: string) {
    setOpen(false);
    router.push(href);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-muted-foreground hover:text-foreground hover:bg-accent flex h-8 items-center gap-2 rounded-md border px-2.5 text-xs transition-colors"
        aria-label="Search pages"
      >
        <Search className="size-3.5" />
        <span className="hidden sm:inline">Search pages…</span>
        <kbd className="bg-muted hidden rounded px-1.5 py-0.5 font-mono text-[10px] sm:inline">Ctrl K</kbd>
      </button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (next) {
            setQuery("");
            setIndex(0);
          }
        }}
      >
        <DialogContent className="top-[15%] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-lg" showCloseButton={false}>
          <DialogTitle className="sr-only">Search pages</DialogTitle>
          <div className="flex items-center gap-2 border-b px-3">
            <Search className="text-muted-foreground size-4 shrink-0" />
            <input
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setIndex((i) => Math.min(i + 1, results.length - 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setIndex((i) => Math.max(i - 1, 0));
                } else if (e.key === "Enter" && results[index]) {
                  e.preventDefault();
                  go(results[index].href);
                }
              }}
              placeholder="Search pages…"
              aria-label="Search pages"
              className="h-11 flex-1 bg-transparent text-sm outline-none"
            />
            <kbd className="bg-muted text-muted-foreground rounded px-1.5 py-0.5 font-mono text-[10px]">Esc</kbd>
          </div>
          <ul ref={listRef} className="max-h-80 overflow-y-auto p-1" role="listbox" aria-label="Pages">
            {results.length === 0 ? (
              <li className="text-muted-foreground px-3 py-6 text-center text-sm">No pages match “{query}”.</li>
            ) : (
              results.map((p, i) => {
                const Icon = navIcon(p.href);
                return (
                  <li
                    key={p.href}
                    data-index={i}
                    role="option"
                    aria-selected={i === index}
                    onMouseMove={() => setIndex(i)}
                    onClick={() => go(p.href)}
                    className={cn(
                      "flex cursor-pointer items-center gap-2.5 rounded-md px-3 py-2 text-sm",
                      i === index ? "bg-primary/10 text-primary" : "text-foreground",
                    )}
                  >
                    <Icon className="size-4 shrink-0" />
                    <span className="flex-1 truncate">{p.label}</span>
                    <span className="text-muted-foreground text-xs">{p.section}</span>
                  </li>
                );
              })
            )}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}
