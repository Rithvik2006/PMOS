"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cleanAnswer, MES_ROLES, normalize, type MesDirectory, type MesRow } from "@/lib/mes/model";
import { collectCommentThemes } from "@/lib/mes/comments";
import { mesReportPath } from "@/lib/mes/links";
import { readMesWorkbook } from "@/lib/mes/workbook";

type Workbook = Awaited<ReturnType<typeof readMesWorkbook>>;
type Field = "department" | "team" | "role";
type Mappings = Record<Field, Record<string, string>>;
const emptyMappings: Mappings = { department: {}, team: {}, role: {} };
const roleAliases: Record<string, string> = {
  president: "lcp", lcp: "lcp", vicepresident: "vice_president", eb: "vice_president",
  teamleader: "senior_manager", seniormanager: "senior_manager", mb: "senior_manager",
  teammember: "junior_manager", juniormanager: "junior_manager", gb: "junior_manager", pmmanager: "pm_manager",
};

function autoMatch(row: Workbook["rows"][number], directory: MesDirectory) {
  const email = row.email.trim().toLowerCase();
  const name = normalize(row.name);
  const matches = email ? directory.people.filter((person) => person.emails.some((value) => value.trim().toLowerCase() === email)) : [];
  if (matches.length === 1) return matches[0].id;
  const byName = name ? directory.people.filter((person) => normalize(person.name) === name) : [];
  return byName.length === 1 ? byName[0].id : "";
}

function departmentMatch(label: string, directory: MesDirectory) {
  const key = normalize(label);
  const variants: Record<string, string> = { bd: "businessdevelopment", mkt: "marketing", pm: "peoplemanagement", fl: "financeandlegal" };
  if (!key) return "";
  const matches = directory.departments.filter((department) => {
    const alias = department.label.match(/\(([^)]+)\)/)?.[1];
    const base = normalize(department.label.replace(/\([^)]*\)/g, ""));
    return normalize(department.label) === key || normalize(alias ?? "") === key || base === (variants[key] ?? key);
  });
  return matches.length === 1 ? matches[0].id : "";
}

export function MesUpload({ directory, namedUpload }: { directory: MesDirectory; namedUpload: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<"closed" | "name" | "upload">("closed");
  const [title, setTitle] = useState("");
  const [book, setBook] = useState<Workbook | null>(null);
  const [mapping, setMapping] = useState<Mappings>(emptyMappings);
  const [matches, setMatches] = useState<string[]>([]);
  const [showMatches, setShowMatches] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const options = {
    department: directory.departments,
    team: directory.teams,
    role: Object.entries(MES_ROLES).map(([id, label]) => ({ id, label })),
  };
  function prepare(value: Workbook) {
    const mappings: Mappings = { department: Object.create(null), team: Object.create(null), role: Object.create(null) };
    for (const row of value.rows) {
      const department = departmentMatch(row.department, directory);
      mappings.department[row.department] = department;
      mappings.role[row.role] = Object.hasOwn(roleAliases, normalize(row.role)) ? roleAliases[normalize(row.role)] : "";
      const teams = directory.teams.filter((team) => normalize(team.label) === normalize(row.team));
      mappings.team[row.team] = row.team && teams.length === 1 ? teams[0].id : "";
    }
    setMapping(mappings);
    setMatches(value.named ? value.rows.map((row) => autoMatch(row, directory)) : []);
    setBook(value);
  }
  async function inspect(file?: File) {
    setBook(null);
    setShowMatches(false);
    setMessage("");
    if (!file) return;
    setBusy(true);
    try {
      prepare(await readMesWorkbook(file, namedUpload));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not read this workbook.");
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!book || !title.trim()) return;
    setBusy(true);
    setMessage("");
    try {
      const rows: MesRow[] = book.rows.map((row, index) => ({
        department: mapping.department[row.department] ?? "",
        team: mapping.team[row.team] ?? "",
        role: mapping.role[row.role] ?? "",
        person: matches[index] ?? "",
        name: book.named ? row.name.slice(0, 200) : "",
        commentThemes: book.named ? undefined : collectCommentThemes(row.answers),
        answers: Object.fromEntries(Object.entries(row.answers)
          .map(([key, value]) => [key, cleanAnswer(key, value, book.named)])
          .filter(([, value]) => value)),
      }));
      const response = await fetch("/mes-extractor/data", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: title.trim(), named: book.named, rows, questionOrder: book.questionOrder }) });
      if (!response.ok) throw new Error(await response.text());
      const { id } = await response.json() as { id: string };
      setBook(null);
      setTitle("");
      setStep("closed");
      toast.success("MES created");
      router.push(mesReportPath(id));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save the import.");
    } finally {
      setBusy(false);
    }
  }

  function cancel() {
    setStep("closed");
    setTitle("");
    setBook(null);
    setMessage("");
  }

  return <Dialog open={step !== "closed"} onOpenChange={(open) => {
    if (busy) return;
    if (open) {
      setMessage("");
      setStep("name");
    } else cancel();
  }}>
    <DialogTrigger render={<Button />}>Add MES</DialogTrigger>
    <DialogContent showCloseButton={!busy} className={step === "upload" ? "max-h-[90dvh] overflow-y-auto sm:max-w-3xl" : ""}>
      <DialogHeader>
        <DialogTitle>{step === "name" ? "New MES" : title.trim()}</DialogTitle>
        <DialogDescription>{step === "name" ? "Give this survey a name." : "Upload the response workbook and review the mappings."}</DialogDescription>
      </DialogHeader>
      {step === "name" ?
      <form className="space-y-3" onSubmit={(event) => {
        event.preventDefault();
        if (title.trim()) setStep("upload");
      }}>
        <label className="grid gap-1 text-sm font-medium">
          MES name
          <Input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Q3 2026 Membership Survey" maxLength={100} required />
        </label>
        <DialogFooter>
          <Button type="submit" disabled={!title.trim()}>Continue</Button>
        </DialogFooter>
      </form>
      : <div className="space-y-4">
      {!namedUpload && <p className="text-muted-foreground text-sm">Remove identifiers from the Responses tab before importing.</p>}
      <Input type="file" accept=".xlsx" aria-label="MES response workbook" disabled={busy} onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        void inspect(file);
      }} />
      {message && <p role="status" className="text-sm">{message}</p>}
      {book && <>
        <p className="text-sm">{book.rows.length} responses from {book.sheet}. {book.named ? "Named import." : "Anonymous import."}</p>
        <div className="grid gap-4 md:grid-cols-3">
          {(["department", "role", "team"] as const).map((field) => {
            const values = [...new Set(book.rows.map((row) => row[field]).filter(Boolean))].sort();
            if (!values.length) return null;
            return <fieldset key={field} className="space-y-2 rounded-md border p-3">
              <legend className="px-1 text-sm font-medium capitalize">{field} mapping</legend>
              {values.map((value) => <label key={value} className="grid gap-1 text-sm">
                <span className="break-words">{value}</span>
                <select disabled={busy} className="bg-background w-full rounded-md border p-2" value={mapping[field][value] || ""}
                  onChange={(event) => setMapping((current) => ({ ...current, [field]: { ...current[field], [value]: event.target.value } }))}>
                  <option value="">Unmapped</option>
                  {options[field].map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                </select>
              </label>)}
            </fieldset>;
          })}
        </div>
        {book.named && <details className="rounded-md border p-3" onToggle={(event) => setShowMatches(event.currentTarget.open)}>
          <summary className="cursor-pointer text-sm font-medium">Review respondent matches ({matches.filter(Boolean).length}/{book.rows.length})</summary>
          <p className="text-muted-foreground py-2 text-sm">Unique email matches are preferred, then unique exact names. Teams come from matched TEA members when the sheet has no mapped team.</p>
          {showMatches && <div className="max-h-96 space-y-2 overflow-auto">
            {book.rows.map((row, index) => <label key={index} className="grid items-center gap-2 text-sm sm:grid-cols-2">
              <span>{row.name || row.email || `Response ${index + 1}`}</span>
              <select disabled={busy} className="bg-background w-full rounded-md border p-2" value={matches[index] ?? ""}
                onChange={(event) => setMatches((current) => current.map((item, i) => i === index ? event.target.value : item))}>
                <option value="">Unmatched</option>
                {directory.people.map((person) => <option key={person.id} value={person.id}>{person.name} · {MES_ROLES[person.role as keyof typeof MES_ROLES] ?? person.role}</option>)}
              </select>
            </label>)}
          </div>}
        </details>}
      </>}
      <DialogFooter>
        <Button variant="outline" disabled={busy} onClick={() => setStep("name")}>Back</Button>
        <Button disabled={busy || !book} onClick={save}>{busy ? "Working…" : "Create MES"}</Button>
      </DialogFooter>
      </div>}
    </DialogContent>
  </Dialog>;
}
