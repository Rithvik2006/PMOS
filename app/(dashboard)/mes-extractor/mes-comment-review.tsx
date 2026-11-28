"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";

type CommentGroup = { key: string; label: string; responses: { name: string; text: string }[] };

export function MesCommentReview({ groups }: { groups: CommentGroup[] }) {
  const [question, setQuestion] = useState(groups[0]?.key ?? "");
  const [query, setQuery] = useState("");
  const active = groups.find((group) => group.key === question) ?? groups[0];
  if (!active) return null;
  const term = query.trim().toLowerCase();
  const matches = active.responses.filter(({ name, text }) =>
    !term || name.toLowerCase().includes(term) || text.toLowerCase().includes(term));
  return <details className="space-y-3 rounded-lg border bg-card p-4">
    <summary className="cursor-pointer font-medium">Review written responses</summary>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="grid min-w-0 gap-1 text-sm">
        Question
        <select className="bg-background w-full rounded-md border p-2" value={active.key} onChange={(event) => setQuestion(event.target.value)}>
          {groups.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm">
        Search comments or names
        <Input value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
    </div>
    <p role="status" className="text-muted-foreground text-sm">{matches.length} of {active.responses.length} responses</p>
    <ul className="max-h-96 divide-y overflow-auto">
      {matches.map(({ name, text }, index) => <li key={index} className="space-y-1 py-3">
        <p className="text-sm font-medium">{name}</p>
        <p className="text-sm whitespace-pre-wrap break-words">{text}</p>
      </li>)}
    </ul>
  </details>;
}
