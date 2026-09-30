"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { submitPeerRecognition, searchNomineesAction } from "@/lib/actions/peer-recognition";
import type { ActivePeerQuestion } from "@/lib/rewards-public-data";
import type { NomineeOption } from "@/lib/rewards-public-data";

export function PeerRecognitionForm({ questions }: { questions: ActivePeerQuestion[] }) {
  const [nominatorName, setNominatorName] = useState("");
  const [nominatorEmail, setNominatorEmail] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<NomineeOption[]>([]);
  const [selected, setSelected] = useState<NomineeOption | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [isSearching, setIsSearching] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  async function handleQueryChange(value: string) {
    setQuery(value);
    setSelected(null);
    if (value.trim().length < 2) {
      setResults([]);
      return;
    }
    setIsSearching(true);
    try {
      setResults(await searchNomineesAction(value));
    } finally {
      setIsSearching(false);
    }
  }

  async function handleSubmit() {
    if (!nominatorName.trim()) {
      toast.error("Enter your name");
      return;
    }
    if (!selected) {
      toast.error("Search for and select who you're recognizing");
      return;
    }
    for (const q of questions) {
      if (q.is_required && !(answers[q.id] ?? "").trim()) {
        toast.error(`"${q.question_text}" is required`);
        return;
      }
    }
    setIsSubmitting(true);
    try {
      const { error } = await submitPeerRecognition({
        nominator_name: nominatorName,
        nominator_email: nominatorEmail,
        is_anonymous: isAnonymous,
        subject_type: selected.subject_type,
        team_member_id: selected.subject_type === "jm" ? selected.id : undefined,
        user_id: selected.subject_type === "sm" ? selected.id : undefined,
        answers,
      });
      if (error) {
        toast.error(error);
        return;
      }
      setSubmitted(true);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to submit");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <Card>
        <CardContent className="p-6 text-sm">
          Thank you — your recognition was submitted. It&apos;ll appear on the public wall once reviewed.
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Recognize a teammate</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-sm font-medium">Your name</label>
          <Input value={nominatorName} onChange={(e) => setNominatorName(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium">Your email (optional)</label>
          <Input type="text" inputMode="email" value={nominatorEmail} onChange={(e) => setNominatorEmail(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium">Keep your identity anonymous?</label>
          <Select value={isAnonymous ? "yes" : "no"} onValueChange={(v) => setIsAnonymous(v === "yes")}>
            <SelectTrigger className="w-full">
              <SelectValue>
                {(value: string | null) => (value === "yes" ? "Yes — hide my name on the public page" : "No — show my name")}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="no">No — show my name</SelectItem>
              <SelectItem value="yes">Yes — hide my name on the public page</SelectItem>
            </SelectContent>
          </Select>
          {isAnonymous && (
            <p className="text-muted-foreground text-xs">
              The organizing team can still see who sent it when reviewing, but your name won&apos;t be published.
            </p>
          )}
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium">Who are you recognizing?</label>
          <Input value={query} onChange={(e) => handleQueryChange(e.target.value)} placeholder="Search by name" />
          {isSearching && <p className="text-muted-foreground text-xs">Searching…</p>}
          {!selected && results.length > 0 && (
            <ul className="divide-y rounded-md border">
              {results.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    className="hover:bg-muted w-full px-3 py-2 text-left text-sm"
                    onClick={() => {
                      setSelected(r);
                      setQuery(r.full_name);
                      setResults([]);
                    }}
                  >
                    {r.full_name} <span className="text-muted-foreground">({r.role_label})</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {selected && <p className="text-success text-xs">Selected: {selected.full_name}</p>}
        </div>

        {questions.map((q) => (
          <div key={q.id} className="space-y-1.5">
            <label className="text-sm font-medium">
              {q.question_text}
              {q.is_required && <span className="text-destructive"> *</span>}
            </label>
            {q.helper_text && <p className="text-muted-foreground text-xs">{q.helper_text}</p>}
            {q.question_type === "short_text" && (
              <Input
                value={answers[q.id] ?? ""}
                onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
              />
            )}
            {q.question_type === "textarea" && (
              <Textarea
                value={answers[q.id] ?? ""}
                onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
              />
            )}
            {q.question_type === "choice" && (
              <Select
                value={answers[q.id] ?? ""}
                onValueChange={(v) => v && setAnswers((prev) => ({ ...prev, [q.id]: v }))}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select an option">
                    {(value: string | null) => value || "Select an option"}
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {(q.choices ?? []).map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        ))}

        <Button onClick={handleSubmit} disabled={isSubmitting}>
          {isSubmitting ? "Submitting..." : "Submit"}
        </Button>
      </CardContent>
    </Card>
  );
}
