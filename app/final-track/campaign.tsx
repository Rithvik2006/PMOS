import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { rankAwards, type Campaign } from "@/lib/final-track/model";
import styles from "./final-track.module.css";
import { PointerMotion } from "./pointer-motion";
import { DiscoOpening } from "./disco-opening";
import { ColourStrands } from "./colour-strands";
import { MetricExplorer, StandingsExplorer } from "./explorers";

const timeline = [
  { date: "7 Dec", label: "Campaign begins", color: "#ddf679" },
  { date: "7–31 Dec", label: "Earn campaign points", color: "#a4eff3" },
  { date: "31 Dec", label: "Campaign concludes", color: "#bfacff" },
  { date: "After the campaign", label: "Rewards & recognition", color: "#faa596" },
];

export function FinalTrackCampaign({ campaign }: { campaign: Campaign }) {
  return (
    <main className={styles.campaign}>
      <ColourStrands />
      <PointerMotion />
      <DiscoOpening />
      <nav aria-label="Campaign sections" className={styles.navigation}>
        <div>
          <a className={styles.brand} href="#top">The Final Track</a>
          <a href="#timeline">Timeline</a>
          <a href="#metrics">Metrics</a>
          <a href="#leaderboard">Leaderboard</a>
        </div>
      </nav>
      <section className={`${styles.section} ${styles.intro}`} id="campaign-details">
        <div>
          <p className={styles.eyebrow}>7–31 December 2026</p>
          <h2>Make December count.</h2>
          <p className={styles.description}>The Final Track is AIESEC in Bengaluru’s December hackathon. Earn extra points for your functional achievements and see where you stand.</p>
          <a className={styles.primary} href="#metrics">Find your scoring metrics <ArrowDown size={17} aria-hidden="true" /></a>
        </div>
        <div className={styles.recordFrame} aria-hidden="true">
          <div className={styles.vinyl}><span /></div>
        </div>
      </section>

      <section id="timeline" className={styles.section}>
        <div className={styles.sectionIntro}>
          <h2>The timeline</h2>
          <p>Count your achievements from 7 to 31 December.</p>
        </div>
        <ol className={styles.timeline}>
          {timeline.map((stage) => <li key={stage.date} data-track-card="" style={{ "--card-accent": stage.color } as CSSProperties}>
            <strong>{stage.date}</strong>
            <span>{stage.label}</span>
          </li>)}
        </ol>
      </section>

      <section id="metrics" className={styles.section}>
        <div className={styles.sectionIntro}>
          <h2>How to earn points</h2>
          <p>Choose a category to see eligible activities and their point values.</p>
        </div>
        <MetricExplorer metrics={campaign.metrics} />
      </section>

      <section id="leaderboard" className={styles.section}>
        <div className={styles.sectionIntro}>
          <h2>Leaderboard</h2>
          <p>Member standings for The Final Track 2026.</p>
        </div>
        <StandingsExplorer standings={rankAwards(campaign.awards)} />
      </section>

      <section className={`${styles.section} ${styles.recognition}`}>
        <div>
          <h2>Rewards &amp; Recognition</h2>
          <p className={styles.description}>Top contenders are recognised after the campaign closes.</p>
        </div>
        <a href="#leaderboard" className={styles.secondary}>View standings <ArrowUpRight size={15} aria-hidden="true" /></a>
      </section>

      <footer className={styles.footer}>
        <Link href="/">AIESEC in Bengaluru</Link>
        <Link href="/final-track/manage">Manage campaign <ArrowUpRight size={14} aria-hidden="true" /></Link>
      </footer>
    </main>
  );
}
