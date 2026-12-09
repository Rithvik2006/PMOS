import type { CSSProperties } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { rankAwards, type Campaign } from "@/lib/final-track/model";
import styles from "./final-track.module.css";
import { PointerMotion } from "./pointer-motion";
import { ColourStrands } from "./colour-strands";
import { MetricExplorer, StandingsExplorer } from "./explorers";

const timeline = [
  { date: "7 Dec", label: "Campaign begins", color: "#ddf679" },
  { date: "7–31 Dec", label: "Earn campaign points", color: "#a4eff3" },
  { date: "31 Dec", label: "Campaign concludes", color: "#bfacff" },
  { date: "RnR", label: "Final recognition", color: "#faa596" },
];

function RecordSleeve({ label = "The Final Track", color = "#a4eff3" }: { label?: string; color?: string }) {
  return (
    <div className={styles.sleeve} style={{ "--card-accent": color } as CSSProperties} aria-hidden="true">
      <Image src="/final-track/record.webp" alt="" width={285} height={285} />
      <div className={styles.sleeveLabel}>THE FINAL TRACK <strong>2026</strong></div>
      <span className={styles.spine}>{label}</span>
    </div>
  );
}

export function FinalTrackCampaign({ campaign }: { campaign: Campaign }) {
  return (
    <main className={styles.campaign}>
      <ColourStrands />
      <PointerMotion />
      <nav aria-label="Campaign sections" className={styles.navigation}>
        <div>
          <a className={styles.brand} href="#top">The Final Track</a>
          <a href="#timeline">Timeline</a>
          <a href="#metrics">Metrics</a>
          <a href="#leaderboard">Leaderboard</a>
        </div>
      </nav>
      <section className={`${styles.section} ${styles.deckHero}`} id="top">
        <div>
          <p className={styles.eyebrow}>AIESEC in Bengaluru · 7–31 December 2026</p>
          <h1><Image src="/final-track/title.webp" alt="The Final Track 2026" width={1050} height={700} preload /></h1>
          <a className={styles.primary} href="#campaign-details">Explore the campaign <ArrowDown size={17} aria-hidden="true" /></a>
        </div>
        <RecordSleeve />
      </section>

      <section className={`${styles.section} ${styles.slideCopy}`} id="campaign-details">
        <h2>The final month</h2>
        <p>Every action, every conversion and every achievement counts.</p>
        <p>This December, what you accomplish determines where you stand.</p>
      </section>

      <section className={`${styles.section} ${styles.slideCopy} ${styles.what}`}>
        <h2>What is The Final Track?</h2>
        <p>A month-long hackathon where you earn more points than usual for functional activities.</p>
        <p>Every achievement contributes to your standing on the leaderboard. Top contenders earn Rewards &amp; Recognition.</p>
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
          <h2>Scoring metrics</h2>
          <p>Choose a category to see eligible activities and their point values.</p>
        </div>
        <MetricExplorer metrics={campaign.metrics} officeDividers={{
          "Front Office": <RecordSleeve label="Front Office" color="#b5a1ff" />,
          "Back Office": <RecordSleeve label="Back Office" color="#ddf679" />,
        }} />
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
        <div className={styles.recognitionArt}>
          <Image src="/final-track/recognition.webp" alt="" width={650} height={638} />
          <a href="#leaderboard" className={styles.secondary}>View standings <ArrowUpRight size={15} aria-hidden="true" /></a>
        </div>
      </section>

      <footer className={styles.footer}>
        <Link href="/">AIESEC in Bengaluru</Link>
        <Link href="/final-track/manage">Manage campaign <ArrowUpRight size={14} aria-hidden="true" /></Link>
      </footer>
    </main>
  );
}
