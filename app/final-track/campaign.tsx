import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import type { Metric } from "@/lib/final-track/model";
import type { buildTrackLeaderboards } from "@/lib/final-track/standings";
import styles from "./final-track.module.css";
import { ColourField } from "./colour-field";
import { PointerMotion } from "./pointer-motion";
import { MetricExplorer, StandingsExplorer } from "./explorers";

const timeline = [
  { date: "9 Dec", label: "Campaign begins", color: "#ddf679" },
  { date: "9–31 Dec", label: "Hackathon period", color: "#a4eff3" },
  { date: "31 Dec", label: "Campaign concludes", color: "#bfacff" },
  { date: "RnR", label: "Final recognition", color: "#faa596" },
];

const performerRewards = [
  { place: "1st place", threshold: "1,500+ points", reward: "5k in sponsored rewards" },
  { place: "2nd place", threshold: "1,100+ points", reward: "3k in sponsored rewards" },
  { place: "3rd place", threshold: "900 points", reward: "2k in sponsored rewards" },
];

export function FinalTrackCampaign({ metrics, standings }: { metrics: Metric[]; standings: Awaited<ReturnType<typeof buildTrackLeaderboards>> }) {
  return (
    <main className={styles.campaign}>
      <ColourField />
      <PointerMotion />
      <div className={styles.hero}>
        <header className={styles.nav}>
          <Link href="/" className={styles.brand}>AIESEC IN BENGALURU</Link>
          <nav aria-label="Final Track" className={styles.links}>
            <a href="#timeline">Timeline</a>
            <a href="#metrics">Metrics</a>
            <a href="#leaderboard">Leaderboard</a>
            <a href="#rewards">Rewards</a>
          </nav>
        </header>
        <div className={styles.heroContent}>
          <div>
            <p className={styles.eyebrow}>9–31 December 2026</p>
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
          <MetricExplorer metrics={metrics} />
        </section>

        <section id="leaderboard" className={styles.section}>
          <div className={styles.sectionIntro}>
            <h2>Leaderboard</h2>
            <p>Member, team and department standings for The Final Track 2026.</p>
          </div>
          <StandingsExplorer key={JSON.stringify([standings.filters, standings.board])} {...standings} />
        </section>

        <section id="rewards" className={styles.recognition} data-track-card="">
          <div><h2>Rewards &amp;<br />Recognition</h2><p>Final recognition follows the end of the campaign.</p></div>
          <Image src="/final-track/recognition.webp" alt="" width={650} height={638} />
          <div className={styles.rewardDetails}>
            <h3>Top 3 performers</h3>
            <p>Each receives a hoodie customised with their name and the campaign theme, plus cash or a reward sponsored by the LC within budget.</p>
            <dl className={styles.rewardList}>
              {performerRewards.map(({ place, threshold, reward }) => (
                <div key={place}>
                  <dt>{place}<span>{threshold}</span></dt>
                  <dd>{reward}</dd>
                </div>
              ))}
            </dl>
            <h3>Department rewards</h3>
            <dl className={styles.rewardList}>
              <div>
                <dt>Best department</dt>
                <dd>LC-sponsored lunch or dinner for the department, or a sponsored department LB karaoke outing.</dd>
              </div>
              <div>
                <dt>Second-best department</dt>
                <dd>50% of department merch sponsored.</dd>
              </div>
            </dl>
          </div>
        </section>
      </div>

      <footer className={styles.footer}>
        <span>AIESEC in Bengaluru</span>
        <Link href="/final-track/manage">Manage campaign <ArrowUpRight size={14} /></Link>
      </footer>
    </main>
  );
}
