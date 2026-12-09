import { connection } from "next/server";
import { loadFinalTrack } from "@/lib/final-track/store";
import { FinalTrackCampaign } from "./campaign";

export const metadata = {
  title: "The Final Track 2026 | AIESEC in Bengaluru",
  description: "The December campaign timeline, scoring metrics and live member leaderboard.",
};

export default async function FinalTrackPage() {
  await connection();
  const { campaign } = await loadFinalTrack();
  return <FinalTrackCampaign campaign={campaign} />;
}
