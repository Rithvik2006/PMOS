import { connection } from "next/server";
import { loadFinalTrack } from "@/lib/final-track/store";
import { buildTrackLeaderboards, type LeaderboardQuery } from "@/lib/final-track/standings";
import { FinalTrackCampaign } from "./campaign";

export const metadata = {
  title: "The Final Track 2026 | AIESEC in Bengaluru",
  description: "The December campaign timeline, scoring metrics and live member leaderboard.",
};

export default async function FinalTrackPage({ searchParams }: { searchParams: Promise<LeaderboardQuery> }) {
  await connection();
  const { campaign } = await loadFinalTrack();
  return <FinalTrackCampaign metrics={campaign.metrics} standings={await buildTrackLeaderboards(campaign.awards, await searchParams)} />;
}
