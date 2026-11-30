"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { formatIST } from "@/lib/date";
import { categories, categoryLabels, effectiveOutcome, formFields, subtypesFor, workbookAction, type Category, type Pipeline, type PipelineMember, type PipelineResponse, type PipelineReview } from "@/lib/mb-pipeline/model";
import { readPipelineWorkbook } from "@/lib/mb-pipeline/workbook";

async function save(data: object) {
  const response = await fetch("/mb-pipeline/data", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
  if (!response.ok) throw new Error(await response.text());
}

function ImportDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<PipelineResponse[]>([]);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function inspect(file?: File) {
    if (!file) return;
    setRows([]);
    setMessage("");
    setBusy(true);
    try {
      setRows(await readPipelineWorkbook(file));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not read the workbook.");
    } finally {
      setBusy(false);
    }
  }
  async function submit() {
    setBusy(true);
    setMessage("");
    try {
      await save({ action: "import", rows });
      setRows([]);
      setOpen(false);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not import these responses.");
    } finally {
      setBusy(false);
    }
  }
  return <Dialog open={open} onOpenChange={(next) => {
    if (busy) return;
    setOpen(next);
    if (!next) { setRows([]); setMessage(""); }
  }}>
    <DialogTrigger render={<Button />}>Import responses</DialogTrigger>
    <DialogContent showCloseButton={!busy}>
      <DialogHeader>
        <DialogTitle>Import form responses</DialogTitle>
        <DialogDescription>Upload the Managerial Board Interest &amp; Readiness Form Excel export. Matching names and portfolios are updated, with their 1:1 reviews kept.</DialogDescription>
      </DialogHeader>
      <label className="grid gap-2 text-sm font-medium">Response workbook
        <Input type="file" accept=".xlsx" disabled={busy} onChange={(event) => void inspect(event.target.files?.[0])} />
      </label>
      {rows.length > 0 && <p role="status" className="text-sm">{rows.length} responses ready to import.</p>}
      {message && <p role="alert" className="text-destructive text-sm">{message}</p>}
      <DialogFooter><Button disabled={!rows.length || busy} onClick={submit}>{busy ? "Working…" : "Analyse responses"}</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}

function ReviewDialog({ member, close }: { member: PipelineMember; close: () => void }) {
  const router = useRouter();
  const { category, subtype, target, suggestion } = effectiveOutcome(member);
  const [values, setValues] = useState<PipelineReview>(() => member.review ?? {
    category, subtype, targetRole: target, role: "", tenure: "", notes: "", wayforward: "", owner: "",
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  function update<K extends keyof PipelineReview>(field: K, value: PipelineReview[K]) {
    setValues((current) => ({ ...current, [field]: value }));
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      await save({ action: "review", id: member.id, reviewedAt: member.reviewedAt ?? "", review: values });
      close();
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save the review.");
    } finally {
      setBusy(false);
    }
  }
  return <Dialog open onOpenChange={(open) => { if (!open && !busy) close(); }}>
    <DialogContent showCloseButton={!busy} className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
      <DialogHeader>
        <DialogTitle>{member.name}</DialogTitle>
        <DialogDescription>{member.portfolio || "Portfolio unavailable"} · {member.review?.category ? "Reviewed" : "Needs 1:1 review"}</DialogDescription>
      </DialogHeader>
      <p className="rounded-md border p-3 text-sm">{suggestion.reason}</p>
      <details className="rounded-md border p-3 text-sm">
        <summary className="cursor-pointer font-medium">Form responses and portfolio preferences</summary>
        <dl className="mt-3 space-y-3">
          {Object.entries(formFields).map(([key, label]) => {
            const value = member.answers[key as keyof typeof formFields];
            return value ? <div key={key}><dt className="font-medium">{label}</dt><dd className="text-muted-foreground whitespace-pre-wrap">{value}</dd></div> : null;
          })}
          <div><dt className="font-medium">Ranked preferences</dt><dd>{[...member.preferences].sort((a, b) => a.rank - b.rank).map(({ portfolio, rank }) => `${rank === 1 ? "1st" : "2nd"} · ${portfolio}`).join(" | ") || "No preferences given"}</dd></div>
        </dl>
      </details>
      <form className="space-y-4" onSubmit={submit}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-medium">Category
            <select className="bg-background rounded-md border p-2" value={values.category} onChange={(event) => {
              setValues((current) => ({ ...current, category: event.target.value as Category | "", subtype: "" }));
            }}>
              <option value="">Uncategorised</option>
              {categories.map((item) => <option key={item} value={item}>Category {item} · {categoryLabels[item]}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-medium">Sub-type
            <select className="bg-background rounded-md border p-2" value={values.subtype} disabled={!values.category || !subtypesFor(values.category).length}
              onChange={(event) => update("subtype", event.target.value)}>
              <option value="">None selected</option>
              {values.category && subtypesFor(values.category).map((item) => <option key={item}>{item}</option>)}
            </select>
          </label>
          {([["role", "Current role"], ["tenure", "Tenure (terms)"], ["targetRole", "Target MB role"], ["owner", "Follow-up owner"]] as const).map(([field, label]) =>
            <label key={field} className="grid gap-1 text-sm font-medium">{label}
              <Input value={values[field]} onChange={(event) => update(field, event.target.value)} maxLength={200} />
            </label>)}
        </div>
        <div className="bg-muted rounded-md p-3 text-sm"><p className="font-medium">Auto Action (CTA)</p>
          <p>{workbookAction(values.category, values.subtype, values.targetRole) || "Choose a category to see its suggested action."}</p>
        </div>
        {([["notes", "Notes from 1:1"], ["wayforward", "Way forward for the member"]] as const).map(([field, label]) =>
          <label key={field} className="grid gap-1 text-sm font-medium">{label}
            <Textarea value={values[field]} onChange={(event) => update(field, event.target.value)} maxLength={6000} />
          </label>)}
        {message && <p role="alert" className="text-destructive text-sm">{message}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={busy} onClick={close}>Cancel</Button>
          <Button type="submit" disabled={busy}>{busy ? "Saving…" : "Save review"}</Button>
        </DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}

export function PipelineDashboard({ data }: { data: Pipeline }) {
  const [mode, setMode] = useState<"pipeline" | "members">("pipeline");
  const [search, setSearch] = useState("");
  const [portfolio, setPortfolio] = useState("");
  const [pendingOnly, setPendingOnly] = useState(false);
  const [editing, setEditing] = useState("");
  const portfolios = [...new Set(data.members.map((member) => member.portfolio).filter(Boolean))].sort();
  const members = data.members.filter((member) => (!portfolio || member.portfolio === portfolio)
    && (!pendingOnly || !member.review?.category) && member.name.toLowerCase().includes(search.trim().toLowerCase()));
  const rows = members.map((member) => ({ member, ...effectiveOutcome(member) }));
  const selected = data.members.find((member) => member.id === editing);
  const groups: (Category | "")[] = [...categories, ""];
  return <div className="space-y-6">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">MB Pipeline Analyser</h1>
        <p className="text-muted-foreground text-sm">Review MB interest, readiness and follow-up actions after a 1:1.</p>
      </div>
      <ImportDialog />
    </header>
    {data.updatedAt && <p className="text-muted-foreground text-xs">Updated {formatIST(data.updatedAt)}</p>}
    <details className="rounded-md border p-3 text-sm">
      <summary className="cursor-pointer font-medium">How to use the pipeline</summary>
      <ol className="mt-2 list-decimal space-y-1 pl-5">
        <li>Ask about their plans, what is holding them back, and what would help them decide.</li>
        <li>Confirm the category and sub-type in their review. Record their target role and 1:1 notes.</li>
        <li>Use Pipeline view to track likely applicants, members who need encouragement, and solvable barriers.</li>
        <li>Use the suggested action to set a way forward and assign a follow-up owner.</li>
        <li>Revisit the pipeline weekly as members’ plans and barriers change.</li>
      </ol>
    </details>
    {data.members.length === 0 ? <Card><CardContent className="p-6 text-sm">Import the Google Form response workbook to start your pipeline.</CardContent></Card> : <>
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">Search members<Input value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <label className="grid gap-1 text-sm">Portfolio
          <select className="bg-background rounded-md border p-2" value={portfolio} onChange={(event) => setPortfolio(event.target.value)}>
            <option value="">All portfolios</option>
            {portfolios.map((item) => <option key={item}>{item}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 py-2 text-sm"><input type="checkbox" checked={pendingOnly} onChange={(event) => setPendingOnly(event.target.checked)} /> Needs review</label>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant={mode === "pipeline" ? "default" : "outline"} onClick={() => setMode("pipeline")}>Pipeline view</Button>
        <Button variant={mode === "members" ? "default" : "outline"} onClick={() => setMode("members")}>Members</Button>
        <span className="text-muted-foreground text-sm">{rows.length} members · {rows.filter(({ member }) => !member.review?.category).length} need review</span>
      </div>
      {mode === "pipeline" ? <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {groups.map((category) => {
          const group = rows.filter((row) => row.category === category);
          if (!category && !group.length) return null;
          return <Card key={category}>
            <CardHeader><CardTitle>{category ? `Category ${category}` : "Uncategorised"} <span className="tabular-nums">· {group.length}</span></CardTitle>
              {category && <p className="text-muted-foreground text-sm">{categoryLabels[category]}</p>}
              {category && group.length > 0 && <p className="text-muted-foreground text-xs">{group.filter(({ member }) => member.review?.category).length} confirmed</p>}
            </CardHeader>
            <CardContent className="space-y-1">
              {group.length === 0 ? <p className="text-muted-foreground text-sm">No members</p> : group.map(({ member }) =>
                <Button key={member.id} variant="ghost" size="sm" className="h-auto w-full justify-start whitespace-normal text-left" onClick={() => setEditing(member.id)}>
                  {member.name}{!member.review?.category && <span className="text-muted-foreground text-xs">Suggested</span>}
                </Button>)}
            </CardContent>
          </Card>;
        })}
      </div> : <div className="overflow-x-auto rounded-lg border">
        <table className="w-full text-left text-sm">
          <thead className="bg-muted"><tr>{["Name", "Portfolio", "Role", "Tenure", "Notes from 1:1", "Category", "Sub-type", "Auto Action (CTA)", "Target MB Role", "Way forward", "Owner"].map((label) => <th key={label} className="px-3 py-2">{label}</th>)}</tr></thead>
          <tbody>
            {rows.map(({ member, category, subtype, target }) => <tr key={member.id} className="border-t align-top">
              <td className="px-3 py-2"><Button variant="link" className="h-auto p-0" onClick={() => setEditing(member.id)}>{member.name}</Button></td>
              {[member.portfolio, member.review?.role, member.review?.tenure, member.review?.notes,
                category ? `Category ${category} · ${categoryLabels[category]}${member.review?.category ? "" : " (suggested)"}` : "",
                subtype, workbookAction(category, subtype, target), target, member.review?.wayforward, member.review?.owner]
                .map((item,index) => <td key={index} className="min-w-24 px-3 py-2 whitespace-pre-wrap">{item || "—"}</td>)}
            </tr>)}
          </tbody>
        </table>
        {rows.length === 0 && <p className="text-muted-foreground p-4 text-sm">No members match these filters.</p>}
      </div>}
    </>}
    {selected && <ReviewDialog key={selected.id} member={selected} close={() => setEditing("")} />}
  </div>;
}
