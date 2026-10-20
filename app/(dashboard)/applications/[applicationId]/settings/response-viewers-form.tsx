"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { updateApplicationResponseViewers } from "@/lib/actions/applications";

type Candidate = {
  id: string;
  full_name: string;
  role: "senior_manager" | "vice_president";
  department_name: string | null;
};

const ROLE_LABEL: Record<Candidate["role"], string> = {
  senior_manager: "Senior Manager",
  vice_president: "Vice President",
};

export function ResponseViewersForm({
  applicationId,
  candidates,
  initialSelectedIds,
}: {
  applicationId: string;
  candidates: Candidate[];
  initialSelectedIds: string[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(new Set(initialSelectedIds));
  const [query, setQuery] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return candidates;
    return candidates.filter(
      (c) => c.full_name.toLowerCase().includes(q) || (c.department_name ?? "").toLowerCase().includes(q),
    );
  }, [candidates, query]);

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleSave() {
    setIsSaving(true);
    try {
      await updateApplicationResponseViewers(applicationId, {
        application_id: applicationId,
        user_ids: [...selected],
      });
      toast.success("Sharing updated");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update sharing");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Share responses</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-muted-foreground text-sm">
          The people you pick can open this form&apos;s Responses page and read every response (view only). They
          can&apos;t edit the form or its settings.
        </p>
        <Input placeholder="Search by name or department" value={query} onChange={(e) => setQuery(e.target.value)} />
        <div className="max-h-64 space-y-1 overflow-y-auto rounded-md border p-2">
          {visible.length === 0 ? (
            <p className="text-muted-foreground p-2 text-sm">No one matches.</p>
          ) : (
            visible.map((c) => (
              <label key={c.id} className="hover:bg-accent flex items-center gap-2 rounded px-1.5 py-1 text-sm">
                <Checkbox checked={selected.has(c.id)} onCheckedChange={() => toggle(c.id)} />
                <span>{c.full_name}</span>
                <span className="text-muted-foreground text-xs">
                  {ROLE_LABEL[c.role]}
                  {c.department_name ? ` · ${c.department_name}` : ""}
                </span>
              </label>
            ))
          )}
        </div>
        <div className="flex items-center justify-between">
          <span className="text-muted-foreground text-sm">{selected.size} selected</span>
          <Button onClick={handleSave} disabled={isSaving}>
            {isSaving ? "Saving..." : "Save sharing"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
