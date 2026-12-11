"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { groups, type Metric, type Participant } from "@/lib/final-track/model";
import { awardTrackPoints, revokeTrackPoints, saveTrackMetric } from "./actions";

const selectClass = "bg-background border-input min-w-0 rounded-lg border px-3 py-2 text-sm";
const initial = { ok: false, message: "" };

function Status({ result }: { result: typeof initial }) {
  if (!result.message) return null;
  return <p role={result.ok ? "status" : "alert"} className={result.ok ? "text-success text-sm" : "text-destructive text-sm"}>{result.message}</p>;
}

export function RevokeAwardForm({ awardId, member, points }: { awardId: string; member: string; points: number }) {
  const [result, action, pending] = useActionState(revokeTrackPoints, initial);
  return (
    <form action={action} className="flex flex-wrap items-center gap-2" onSubmit={(event) => {
      if (!window.confirm(`Revoke ${points.toLocaleString("en-IN")} points from ${member}?`)) event.preventDefault();
    }}>
      <input type="hidden" name="awardId" value={awardId} />
      <Button type="submit" variant="destructive" size="sm" disabled={pending || result.ok}>
        {pending ? "Revoking…" : "Revoke"}
      </Button>
      <Status result={result} />
    </form>
  );
}

export function AwardForm({ participants, metrics }: { participants: Participant[]; metrics: Metric[] }) {
  const [result, action, pending] = useActionState(awardTrackPoints, initial);
  const [memberSearch, setMemberSearch] = useState("");
  const [metricId, setMetricId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const search = memberSearch.trim().toLowerCase();
  const matchingMembers = participants.filter((member) => member.name.toLowerCase().includes(search));
  const points = metrics.find((metric) => metric.id === metricId)?.points;
  return (
    <form action={action} className="grid gap-4">
      <div className="grid gap-2">
        <label className="grid gap-1.5 text-sm font-medium">Search members
          <Input type="search" placeholder="Search by name" value={memberSearch} onChange={(event) => setMemberSearch(event.target.value)} disabled={pending || !participants.length} />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">Member
          <select key={search} name="participant" aria-label="Member" className={selectClass} required defaultValue="">
            <option value="" disabled>Select a member</option>
            {matchingMembers.map((member) => <option key={member.id} value={member.id}>{member.name}{member.department ? ` · ${member.department}` : ""}</option>)}
          </select>
        </label>
        {participants.length > 0 && matchingMembers.length === 0 && <p className="text-muted-foreground text-sm" role="status">No members match this name.</p>}
      </div>
      <label className="grid gap-1.5 text-sm font-medium">Activity
        <select name="metric" className={selectClass} required value={metricId} onChange={(event) => setMetricId(event.target.value)}>
          <option value="" disabled>Select an activity</option>
          {groups.map((group) => (
            <optgroup key={group.id} label={group.title}>
              {metrics.filter((metric) => metric.group === group.id).map((metric) => <option key={metric.id} value={metric.id}>{metric.name} · {metric.points} pts</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      <label className="grid gap-1.5 text-sm font-medium">Quantity
        <Input name="quantity" type="number" required min={1} max={100} step={1} value={quantity} onChange={(event) => setQuantity(event.target.value)} />
      </label>
      {points !== undefined && <p className="text-muted-foreground text-sm">Total points {(points * Number(quantity)).toLocaleString("en-IN")}</p>}
      <div><Button type="submit" disabled={pending || !matchingMembers.length}>{pending ? "Adding points…" : "Add points"}</Button></div>
      {!participants.length && <p className="text-muted-foreground text-sm">There are no active members to award.</p>}
      <Status result={result} />
    </form>
  );
}

export function MetricForm({ metric }: { metric?: Metric }) {
  const [result, action, pending] = useActionState(saveTrackMetric, initial);
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="metricId" value={metric?.id ?? ""} />
      <label className="grid gap-1.5 text-sm font-medium">Category
        <select name="group" className={selectClass} required defaultValue={metric?.group ?? "outgoing"}>
          {groups.map((group) => <option key={group.id} value={group.id}>{group.title}</option>)}
        </select>
      </label>
      <label className="grid gap-1.5 text-sm font-medium">Activity
        <Input name="name" required maxLength={140} defaultValue={metric?.name} />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">Points per activity
        <Input name="points" type="number" required min={1} max={10000} step={1} defaultValue={metric?.points} />
      </label>
      <div><Button type="submit" disabled={pending}>{pending ? "Saving…" : metric ? "Save changes" : "Add metric"}</Button></div>
      <Status result={result} />
    </form>
  );
}
