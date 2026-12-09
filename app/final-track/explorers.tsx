"use client";

import { useState, type CSSProperties } from "react";
import { Search, Trophy } from "lucide-react";
import { groups, type Metric, type MetricGroup } from "@/lib/final-track/model";
import { Podium } from "@/app/rewards/_components/podium";
import type { buildTrackLeaderboards, TrackLeaderboards } from "@/lib/final-track/standings";
import styles from "./final-track.module.css";

const groupNames: Record<MetricGroup, string> = {
  outgoing: "Outgoing",
  incoming: "Incoming",
  marketing: "Marketing",
  business: "Business Development",
  membership: "Membership",
};

export function MetricExplorer({ metrics }: { metrics: Metric[] }) {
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
        {shown.map((group) => {
          const rows = metrics.filter((metric) => metric.group === group.id);
          const { office } = group;
          return (
            <article key={group.id} className={styles.metric} data-track-card="" style={{ "--card-accent": group.color } as CSSProperties}>
              {office !== "Membership" && <p className={styles.officeTag}>{office}</p>}
              <h3>{group.title}</h3>
              {rows.length ? <table aria-label={group.title}>
                <thead><tr><th scope="col">Activity</th><th scope="col">Points</th></tr></thead>
                <tbody>{rows.map((metric) => (
                  <tr key={metric.id}><th scope="row">{metric.name}</th><td>{metric.points.toLocaleString("en-IN")}</td></tr>
                ))}</tbody>
              </table> : <p className={styles.description}>No activities yet.</p>}
            </article>
          );
        })}
      </div>
    </div>
  );
}

const boards = [
  { id: "members", label: "Members", search: "Name or department" },
  { id: "teams", label: "Teams", search: "Team or department" },
  { id: "departments", label: "Departments", search: "Department name" },
] as const;

export function StandingsExplorer({ filters, invalidRange, departmentOptions, leaderboards, board }: Awaited<ReturnType<typeof buildTrackLeaderboards>>) {
  const [selected, setSelected] = useState<keyof TrackLeaderboards>(board);
  const [query, setQuery] = useState("");
  const search = query.trim().toLowerCase();
  const standings = leaderboards[selected];
  const shown = standings.filter(({ name, subtitle }) => [name, subtitle].some((value) => value?.toLowerCase().includes(search)));
  const activeBoard = boards.find(({ id }) => id === selected)!;

  return (
    <div>
      <form className={styles.leaderboardFilters} action="/final-track#leaderboard" method="get">
        <input type="hidden" name="board" value={selected} />
        <label>From date<input type="date" name="from" defaultValue={filters.from} /></label>
        <label>To date<input type="date" name="to" defaultValue={filters.to} /></label>
        <label>Department
          <select name="department" aria-label="Department" defaultValue={filters.department}>
            <option value="">All departments</option>
            {departmentOptions.map(({ value, name }) => <option key={value} value={value}>{name}</option>)}
          </select>
        </label>
        <div className={styles.filterActions}>
          <button type="submit" className={styles.primary}>Apply filters</button>
          {(filters.from || filters.to || filters.department) && <a href={"/final-track?board=" + selected + "#leaderboard"}>Clear</a>}
        </div>
        <p className={styles.filterNote}>Dates use the day points were awarded in IST, including both selected dates.</p>
      </form>
      {invalidRange && <p className={styles.empty} role="alert">The from date must be on or before the to date.</p>}
      <div className={styles.filters} role="group" aria-label="Leaderboard views">
        {boards.map(({ id, label }) => <button key={id} type="button" aria-pressed={selected === id} aria-controls="campaign-standings" onClick={() => {
          setSelected(id);
          setQuery("");
        }}>{label}</button>)}
      </div>
      <div className={styles.standings} id="campaign-standings">
        {standings.length ? <>
          <Podium
            top3={standings.slice(0, 3).map((row) => ({
              full_name: row.name, photo_url: row.photoUrl ?? null, department_name: row.subtitle,
              total_points: row.points, rank: row.rank,
            }))}
            theme={{ podium: styles.podium, steps: { 1: styles.stepFirst, 2: styles.stepSecond, 3: styles.stepThird } }}
          />
          <label className={styles.search}>
            <span>Search {activeBoard.label.toLowerCase()}</span>
            <div><Search size={17} aria-hidden="true" /><input type="search" placeholder={activeBoard.search} value={query} onChange={(event) => setQuery(event.target.value)} /></div>
          </label>
          {shown.length ? <table aria-label={activeBoard.label + " standings"}>
            <thead><tr><th scope="col">Rank</th><th scope="col">{activeBoard.label}</th><th scope="col">Points</th></tr></thead>
            <tbody>{shown.map((row, index) => (
              <tr key={index}><td>#{row.rank}</td><th scope="row">{row.name}{row.subtitle && <span>{row.subtitle}</span>}</th><td>{row.points.toLocaleString("en-IN")}</td></tr>
            ))}</tbody>
          </table> : <p className={styles.empty} role="status">No results match your search.</p>}
        </> : <div className={styles.empty}><Trophy size={25} aria-hidden="true" /><p>No {activeBoard.label.toLowerCase()} have points for these filters.</p></div>}
      </div>
    </div>
  );
}
