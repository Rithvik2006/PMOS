export type StoryMember = { name: string; points: number };

const WIDTH = 1080;
const HEIGHT = 1920;
const CREAM = "#fffbed";
const INK = "#301513";
const RED = "#811f19";
const POINTS = new Intl.NumberFormat("en-IN");

function rounded(
  ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number,
  radius: number, color: string | CanvasGradient,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fillStyle = color;
  ctx.fill();
}

function fitText(ctx: CanvasRenderingContext2D, value: string, maxWidth: number) {
  if (ctx.measureText(value).width <= maxWidth) return value;
  const chars = Array.from(value);
  while (chars.length && ctx.measureText(chars.join("") + "…").width > maxWidth) chars.pop();
  return chars.join("").trimEnd() + "…";
}

function podiumName(ctx: CanvasRenderingContext2D, name: string, x: number, y: number) {
  const words = name.trim().split(/\s+/);
  const maxWidth = 242;
  ctx.font = "bold 29px Georgia, serif";
  const lines: string[] = [];
  while (words.length && lines.length < 2) {
    let line = words.shift()!;
    while (words.length && ctx.measureText(line + " " + words[0]).width <= maxWidth) {
      line += " " + words.shift();
    }
    lines.push(line);
  }
  if (words.length) lines[lines.length - 1] += " " + words.join(" ");
  ctx.fillStyle = INK;
  lines.forEach((line, index) => ctx.fillText(fitText(ctx, line, maxWidth), x, y - (lines.length - index - 1) * 33));
}

function drawPodium(ctx: CanvasRenderingContext2D, members: StoryMember[]) {
  const floor = 1198;
  const steps = [
    { rank: 2, x: 132, top: 1020, light: "#eee1d7", dark: "#a77363", text: INK },
    { rank: 3, x: 690, top: 1065, light: "#f5d3ae", dark: "#b67450", text: INK },
    { rank: 1, x: 399, top: 947, light: "#9a3021", dark: "#58100c", text: "#fff1cf" },
  ];
  for (const step of steps) {
    const member = members[step.rank - 1];
    if (!member) continue;
    const width = step.rank === 1 ? 282 : 258;
    const middle = step.x + width / 2;
    const background = ctx.createLinearGradient(step.x, step.top, step.x + width, floor);
    background.addColorStop(0, step.light);
    background.addColorStop(1, step.dark);
    rounded(ctx, step.x, step.top, width, floor - step.top, 18, background);
    podiumName(ctx, member.name, middle, step.top - 53);
    ctx.fillStyle = RED;
    ctx.font = "600 24px Arial, sans-serif";
    ctx.fillText(`${POINTS.format(member.points)} pts`, middle, step.top - 20);
    ctx.font = `bold ${step.rank === 1 ? 122 : 85}px Georgia, serif`;
    ctx.fillStyle = step.text;
    ctx.fillText(String(step.rank), middle, step.top + (floor - step.top) * 0.74);
  }
}

function drawLeaderboard(ctx: CanvasRenderingContext2D, members: StoryMember[], memberCount: number) {
  ctx.fillStyle = CREAM;
  // Cover the full grey placeholder, including its compressed edges.
  ctx.fillRect(91, 715, 908, 857);
  ctx.strokeStyle = "#be8a58";
  ctx.lineWidth = 2;
  ctx.strokeRect(108, 733, 864, 814);
  ctx.textAlign = "center";
  ctx.fillStyle = RED;
  ctx.font = "bold 34px Georgia, serif";
  ctx.fillText("Member Leaderboard", 540, 790);
  ctx.fillStyle = "#c69664";
  ctx.fillRect(510, 808, 60, 2);
  drawPodium(ctx, members);

  members.slice(3, 5).forEach((member, index) => {
    const y = 1225 + index * 78;
    rounded(ctx, 136, y, 808, 66, 12, index === 0 ? "#f2e3cf" : "#f6e9d9");
    ctx.fillStyle = RED;
    ctx.font = "bold 30px Georgia, serif";
    ctx.fillText(String(index + 4), 171, y + 43);
    ctx.textAlign = "left";
    ctx.fillStyle = INK;
    ctx.font = "bold 29px Georgia, serif";
    ctx.fillText(fitText(ctx, member.name, 530), 214, y + 43);
    ctx.textAlign = "right";
    ctx.font = "600 24px Arial, sans-serif";
    ctx.fillText(`${POINTS.format(member.points)} pts`, 914, y + 43);
    ctx.textAlign = "center";
  });

  // Only the top five names are published in the video. Suggest the lower
  // ranks with blurred silhouettes and leave the area below for the sticker.
  const trailing = Math.min(Math.max(0, memberCount - 5), 3);
  for (let i = 0; i < trailing; i++) {
    const y = 1379 + i * 43;
    ctx.save();
    ctx.filter = `blur(${6 + i * 4}px)`;
    ctx.globalAlpha = 0.62 - i * 0.14;
    rounded(ctx, 140, y, 800, 30, 12, "#e7cdb3");
    rounded(ctx, 168, y + 9, 26, 10, 5, "#975938");
    rounded(ctx, 218, y + 9, 240 + i * 34, 10, 5, "#975938");
    rounded(ctx, 816, y + 9, 90, 10, 5, "#975938");
    ctx.restore();
  }
  const fade = ctx.createLinearGradient(0, 1358, 0, 1535);
  fade.addColorStop(0, "rgba(255,251,237,0)");
  fade.addColorStop(1, CREAM);
  ctx.fillStyle = fade;
  ctx.fillRect(123, 1358, 834, 183);
}

function drawMonth(ctx: CanvasRenderingContext2D, month: string) {
  rounded(ctx, 241, 449, 598, 126, 20, "#fffdf0");
  ctx.textAlign = "center";
  ctx.fillStyle = INK;
  ctx.font = "bold 92px Georgia, serif";
  ctx.fillText(month, 540, 548, 558);
}

export async function recordStory({
  month, members, memberCount, signal, onProgress,
}: {
  month: string;
  members: StoryMember[];
  memberCount: number;
  signal: AbortSignal;
  onProgress: (percentage: number) => void;
}) {
  const mimeType = typeof MediaRecorder !== "undefined"
    ? ["video/mp4;codecs=avc1.420034", "video/mp4;codecs=avc1"].find((type) => MediaRecorder.isTypeSupported(type))
    : undefined;
  const canvas = document.createElement("canvas");
  if (!mimeType || !canvas.captureStream) {
    throw new Error("This browser can’t create the Story MP4. Try Chrome or Edge on a computer.");
  }
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d");
  const overlay = document.createElement("canvas");
  overlay.width = WIDTH;
  overlay.height = HEIGHT;
  const overlayContext = overlay.getContext("2d");
  if (!ctx || !overlayContext) throw new Error("Video graphics are unavailable in this browser.");
  drawLeaderboard(overlayContext, members, memberCount);
  drawMonth(overlayContext, month);

  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  const stream = canvas.captureStream(30);
  let recorder: MediaRecorder | undefined;
  let frame = 0;
  const recording = new AbortController();
  const stop = AbortSignal.any([signal, recording.signal]);
  const abortOnHidden = () => {
    if (document.hidden) recording.abort(new Error("Keep this tab open while the Story video is being prepared."));
  };
  document.addEventListener("visibilitychange", abortOnHidden);
  let deadline = 0;
  try {
    return await new Promise<Blob>((resolve, reject) => {
      const fail = () => reject(new Error("Couldn’t create the Story video. Try again in Chrome or Edge."));
      stop.addEventListener("abort", () => reject(stop.reason), { once: true });
      abortOnHidden();
      if (stop.aborted) {
        reject(stop.reason);
        return;
      }
      deadline = window.setTimeout(fail, 60_000);
      video.onerror = fail;
      video.onloadeddata = () => {
        try {
          const activeRecorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 9_000_000 });
          recorder = activeRecorder;
          const chunks: Blob[] = [];
          activeRecorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
          activeRecorder.onerror = fail;
          activeRecorder.onstop = () => {
            if (!chunks.length) fail();
            else resolve(new Blob(chunks, { type: "video/mp4" }));
          };
          function render() {
            ctx!.drawImage(video, 0, 0, WIDTH, HEIGHT);
            ctx!.drawImage(overlay, 0, 0);
            onProgress(Math.min(99, Math.floor(100 * video.currentTime / video.duration)));
          }
          function tick() {
            render();
            frame = requestAnimationFrame(tick);
          }
          video.onended = () => {
            cancelAnimationFrame(frame);
            activeRecorder.stop();
          };
          render();
          activeRecorder.start();
          void video.play().then(() => {
            if (!stop.aborted && activeRecorder.state === "recording") tick();
          }).catch(fail);
        } catch {
          fail();
        }
      };
      video.src = "/rnr-story-template.mp4";
    });
  } finally {
    clearTimeout(deadline);
    document.removeEventListener("visibilitychange", abortOnHidden);
    recording.abort();
    cancelAnimationFrame(frame);
    video.pause();
    video.removeAttribute("src");
    video.load();
    if (recorder?.state === "recording") recorder.stop();
    stream.getTracks().forEach((track) => track.stop());
  }
}
