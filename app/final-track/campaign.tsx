import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowUpRight, Trophy } from "lucide-react";
import { groups, rankAwards, type Campaign } from "@/lib/final-track/model";
import styles from "./final-track.module.css";
import { PointerMotion } from "./pointer-motion";
import { DiscoOpening } from "./disco-opening";

const timeline = [
  { date: "7 Dec", label: "Campaign begins", color: "#ddf679" },
  { date: "7–31 Dec", label: "Hackathon period", color: "#a4eff3" },
  { date: "31 Dec", label: "Campaign concludes", color: "#bfacff" },
  { date: "RnR", label: "Final recognition", color: "#faa596" },
];

export function FinalTrackCampaign({ campaign }: { campaign: Campaign }) {
  const standings = rankAwards(campaign.awards);
  return (
    <main className={styles.campaign}>
      <PointerMotion />
      <DiscoOpening />
      <div className={styles.hero} id="campaign-details">
        <header className={styles.nav}>
          <Link href="/" className={styles.brand}>AIESEC IN BENGALURU</Link>
          <nav aria-label="Final Track" className={styles.links}>
            <a href="#timeline">Timeline</a>
            <a href="#metrics">Metrics</a>
            <a href="#leaderboard">Leaderboard</a>
          </nav>
        </header>
        <div className={styles.heroContent}>
          <div>
            <p className={styles.eyebrow}>7–31 December 2026</p>
            <h1>
              <Image className={styles.wordmark} src="/final-track/title.webp" alt="The Final Track" width={1050} height={700} preload />
            </h1>
            <p className={styles.lead}>The final month is here. Earn extra points for your functional achievements and see where you stand.</p>
            <div className={styles.heroActions}>
              <a className={styles.primary} href="#leaderboard">View leaderboard <ArrowDown size={16} /></a>
              <a className={styles.secondary} href="#metrics">See scoring metrics</a>
            </div>
          </div>
          <div className={styles.recordSleeve} aria-hidden="true">
            <span className={styles.recordSpine}>THE FINAL TRACK</span>
            <Image src="/final-track/record.webp" alt="" width={285} height={285} />
            <div className={styles.sleeveLabel}>THE FINAL TRACK <strong>2026</strong></div>
          </div>
        </div>
      </div>

      <div className={styles.content}>
        <section id="timeline" className={styles.section}>
          <div className={styles.sectionIntro}>
            <h2 className={styles.lime}>The timeline</h2>
            <p>Every achievement during the December hackathon contributes to your place on the leaderboard. Top contenders earn Rewards &amp; Recognition.</p>
          </div>
          <ol className={styles.timeline}>
            {timeline.map((stage) => <li key={stage.date} data-track-card="">
              <strong style={{ color: stage.color }}>{stage.date}</strong>
              <span>{stage.label}</span>
            </li>)}
          </ol>
        </section>

        <section id="metrics" className={styles.section}>
          <div className={styles.sectionIntro}>
            <h2>How to earn points</h2>
            <p>Find your activity and the points it earns each time.</p>
          </div>
          <div className={styles.metrics}>
            {groups.map((group) => (
              <article className={styles.metric} key={group.id} data-track-card="">
                {group.id !== "membership" && <p className={styles.eyebrow} style={{ color: group.color }}>{group.office}</p>}
                <h3 style={{ color: group.color }}>{group.title}</h3>
                <table>
                  <thead><tr style={{ color: group.color }}><th scope="col">Activity</th><th scope="col">Points</th></tr></thead>
                  <tbody>{campaign.metrics.filter((metric) => metric.group === group.id).map((metric) => (
                    <tr key={metric.id}><th scope="row">{metric.name}</th><td style={{ color: group.color }}>{metric.points.toLocaleString("en-IN")}</td></tr>
                  ))}</tbody>
                </table>
              </article>
            ))}
          </div>
        </section>

        <section id="leaderboard" className={styles.section}>
          <div className={styles.sectionIntro}>
            <h2>Leaderboard</h2>
            <p>Member standings for The Final Track 2026.</p>
          </div>
          <div className={styles.standings} data-track-card="">
            {standings.length ? <table>
              <thead><tr><th scope="col">Rank</th><th scope="col">Member</th><th scope="col">Points</th></tr></thead>
              <tbody>{standings.map((row, index) => (
                <tr key={index}><td>#{row.rank}</td><th scope="row">{row.name}{row.department && <span>{row.department}</span>}</th><td>{row.points.toLocaleString("en-IN")}</td></tr>
              ))}</tbody>
            </table> : <div className={styles.empty}><Trophy size={25} aria-hidden="true" /><p>Standings will appear here once points are awarded.</p></div>}
          </div>
        </section>

        <section className={styles.recognition} data-track-card="">
          <div><h2>Rewards &amp;<br />Recognition</h2><p>Final recognition follows the end of the campaign.</p></div>
          <Image src="/final-track/recognition.webp" alt="" width={650} height={638} />
        </section>
      </div>

      <footer className={styles.footer}>
        <span>AIESEC in Bengaluru</span>
        <Link href="/final-track/manage">Manage campaign <ArrowUpRight size={14} /></Link>
      </footer>
    </main>
  );
}
