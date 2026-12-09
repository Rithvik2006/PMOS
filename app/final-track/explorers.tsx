"use client";

import { Fragment, useState, type CSSProperties, type ReactNode } from "react";
import { Search, Trophy } from "lucide-react";
import { groups, type Metric, type MetricGroup } from "@/lib/final-track/model";
import styles from "./final-track.module.css";

const groupNames: Record<MetricGroup, string> = {
  outgoing: "Outgoing",
  incoming: "Incoming",
  marketing: "Marketing",
  business: "Business Development",
  membership: "Membership",
};

export function MetricExplorer({ metrics, officeDividers }: { metrics: Metric[]; officeDividers: Record<"Front Office" | "Back Office", ReactNode> }) {
  const [selected, setSelected] = useState<MetricGroup | "all">("all");
  const shown = groups.filter(({ id }) => selected === "all" || id === selected);
  return (
    <div>
      <div className={styles.filters} role="group" aria-label="Metric category">
        <button type="button" aria-pressed={selected === "all"} aria-controls="campaign-metrics" onClick={() => setSelected("all")}>All activities</button>
        {groups.map(({ id }) => (
          <button type="button" key={id} aria-pressed={selected === id} aria-controls="campaign-metrics" onClick={() => setSelected(id)}>{groupNames[id]}</button>
        ))}
      </div>
      <div className={styles.metricGrid} id="campaign-metrics" key={selected}>
        {shown.map((group, index) => {
          const rows = metrics.filter((metric) => metric.group === group.id);
          const { office } = group;
          return (
            <Fragment key={group.id}>
            {selected === "all" && office !== "Membership" && shown[index - 1]?.office !== office && (
              <div className={styles.officeDisplay} data-office={office}>
                <h3>{office}</h3>{officeDividers[office]}
              </div>
            )}
            <article className={styles.metric} data-track-card="" style={{ "--card-accent": group.color } as CSSProperties}>
              {office !== "Membership" && <p className={styles.officeTag}>{office}</p>}
              <h3>{group.title}</h3>
              {rows.length ? <table aria-label={group.title}>
                <thead><tr><th scope="col">Activity</th><th scope="col">Points</th></tr></thead>
                <tbody>{rows.map((metric) => (
                  <tr key={metric.id}><th scope="row">{metric.name}</th><td>{metric.points.toLocaleString("en-IN")}</td></tr>
                ))}</tbody>
              </table> : <p className={styles.description}>No activities yet.</p>}
            </article>
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}

type Standing = { name: string; department: string | null; points: number; rank: number };

export function StandingsExplorer({ standings }: { standings: Standing[] }) {
  const [query, setQuery] = useState("");
  const search = query.trim().toLowerCase();
  const shown = standings.filter(({ name, department }) => [name, department].some((value) => value?.toLowerCase().includes(search)));

  if (!standings.length) return <div className={styles.empty}><Trophy size={25} aria-hidden="true" /><p>Standings will appear here once points are awarded.</p></div>;

  return (
    <div className={styles.standings}>
      <label className={styles.search}>
        <span>Find a member</span>
        <div><Search size={17} aria-hidden="true" /><input type="search" placeholder="Name or department" value={query} onChange={(event) => setQuery(event.target.value)} /></div>
      </label>
      {shown.length ? <table>
        <thead><tr><th scope="col">Rank</th><th scope="col">Member</th><th scope="col">Points</th></tr></thead>
        <tbody>{shown.map((row, index) => (
          <tr key={index}><td>#{row.rank}</td><th scope="row">{row.name}{row.department && <span>{row.department}</span>}</th><td>{row.points.toLocaleString("en-IN")}</td></tr>
        ))}</tbody>
      </table> : <p className={styles.empty} role="status">No members match your search.</p>}
    </div>
  );
}
