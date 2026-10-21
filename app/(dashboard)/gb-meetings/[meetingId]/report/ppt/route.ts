import { getCurrentUser } from "@/lib/auth/session";
import { isOrgManager } from "@/lib/auth/guards";
import { isGbAiSummaryEnabled, loadGbMeeting, loadPreviousGbMeeting } from "@/lib/gb-meetings/data";
import { buildGbmReport } from "@/lib/gb-meetings/report";
import { gbmAiSummarySchema } from "@/lib/gb-meetings/ai-summary";
import { buildGbmDeck } from "@/lib/gb-meetings/report-deck";
import { renderDeckPptx, pptxResponse } from "@/lib/report-ppt/pptx";
import { formatGbmDate } from "../../../format";

// The GB Meeting report as a PowerPoint in the Roohafza GB template —
// named, or anonymous with ?view=anonymous.
export async function GET(request: Request, { params }: { params: Promise<{ meetingId: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new Response("Not signed in", { status: 401 });
  if (!isOrgManager(user)) return new Response("Forbidden", { status: 403 });

  const { meetingId } = await params;
  const anonymous = new URL(request.url).searchParams.get("view") === "anonymous";

  const data = await loadGbMeeting(meetingId);
  if (!data) return new Response("Meeting not found", { status: 404 });
  const [previous, aiEnabled] = await Promise.all([loadPreviousGbMeeting(data.meeting), isGbAiSummaryEnabled()]);
  const report = buildGbmReport(data, previous);
  const stored = aiEnabled ? gbmAiSummarySchema.safeParse(data.meeting.ai_summary) : null;

  const deck = buildGbmDeck({
    data,
    report,
    anonymous,
    aiSummary: stored?.success ? stored.data : null,
    formattedDate: formatGbmDate(data.meeting.held_on),
  });
  return pptxResponse(await renderDeckPptx(deck), `${deck.fileTitle}.pptx`);
}
