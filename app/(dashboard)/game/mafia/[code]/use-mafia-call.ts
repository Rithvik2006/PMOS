"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { mafiaCallConfig, mafiaSignal } from "@/lib/actions/mafia";
import type { MafiaIncomingSignal, MafiaSignal } from "@/lib/games/mafia";

// The table's voice and video call. Every player on the call links straight
// to every other player's browser; the server only carries the few setup
// messages each pair needs to find one another (see mafia_signals).

export type MafiaCallPeer = { stream: MediaStream | null; connected: boolean; cam: boolean; mic: boolean };
type Peers = Record<string, MafiaCallPeer>;

// Small, light video: up to 15 other players are sending theirs too.
const VIDEO: MediaTrackConstraints = { width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 15, max: 20 } };
const MAX_VIDEO_BITRATE = 150_000;
// Long enough for a relay address to come back before the description is sent.
const GATHER_MS = 4000;
const RETRIES = 2;

class MafiaCall {
  active = false;
  local: MediaStream | null = null;
  private pcs = new Map<string, RTCPeerConnection>();
  private ice: RTCIceServer[] = [];
  private retries = new Map<string, number>();
  // For each link this player offered: which attempt is current, and when it began.
  private attempts = new Map<string, { id: string; at: number }>();
  private players: string[] = [];
  private startedAt = 0;
  private flags = { cam: true, mic: true };

  constructor(
    private code: string,
    private me: string,
    private onPeers: (update: (peers: Peers) => Peers) => void,
    // Called if the camera stops on its own (unplugged, or taken by another app).
    private onCameraLost: () => void,
  ) {}

  private send(to: string[], signal: MafiaSignal) {
    if (to.length === 0) return;
    mafiaSignal(this.code, to, signal).catch(() => {
      // A lost setup message only delays that one link; the retry covers it.
    });
  }

  private patch(id: string, change: Partial<MafiaCallPeer> | null) {
    this.onPeers((peers) => {
      if (change === null) {
        const rest = { ...peers };
        delete rest[id];
        return rest;
      }
      const before: MafiaCallPeer = peers[id] ?? { stream: null, connected: false, cam: true, mic: true };
      return { ...peers, [id]: { ...before, ...change } };
    });
  }

  private drop(id: string) {
    this.pcs.get(id)?.close();
    this.pcs.delete(id);
    this.patch(id, null);
  }

  // Of any two players, the one whose id sorts first makes the offer.
  private offers(to: string) {
    return this.me < to;
  }

  private connect(id: string): RTCPeerConnection {
    this.pcs.get(id)?.close();
    const pc = new RTCPeerConnection({ iceServers: this.ice });
    this.pcs.set(id, pc);
    this.patch(id, { connected: false });
    for (const track of this.local?.getTracks() ?? []) pc.addTrack(track, this.local!);
    pc.ontrack = (e) => this.patch(id, { stream: e.streams[0] ?? new MediaStream([e.track]) });
    pc.onconnectionstatechange = () => {
      if (this.pcs.get(id) !== pc) return;
      if (pc.connectionState === "connected") {
        this.retries.delete(id);
        this.patch(id, { connected: true });
      } else if (pc.connectionState === "failed") {
        this.patch(id, { connected: false });
        const tries = this.retries.get(id) ?? 0;
        if (this.offers(id) && tries < RETRIES) {
          this.retries.set(id, tries + 1);
          setTimeout(() => {
            if (this.active && this.pcs.get(id) === pc) void this.offer(id);
          }, 1500);
        }
      }
    };
    return pc;
  }

  // Waits for the browser to list the routes it can be reached by, so the
  // whole description goes in one message.
  private gathered(pc: RTCPeerConnection): Promise<void> {
    if (pc.iceGatheringState === "complete") return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        pc.removeEventListener("icegatheringstatechange", check);
        clearTimeout(timer);
        resolve();
      };
      const check = () => pc.iceGatheringState === "complete" && done();
      const timer = setTimeout(done, GATHER_MS);
      pc.addEventListener("icegatheringstatechange", check);
    });
  }

  private limit(pc: RTCPeerConnection) {
    for (const sender of pc.getSenders()) {
      if (sender.track?.kind !== "video") continue;
      const params = sender.getParameters();
      if (!params.encodings?.length) continue;
      params.encodings[0].maxBitrate = MAX_VIDEO_BITRATE;
      sender.setParameters(params).catch(() => {});
    }
  }

  // True when an offer to this player went out moments ago and is still
  // being answered, so a second "hello" or "ready" doesn't restart it.
  private offering(id: string): boolean {
    const attempt = this.attempts.get(id);
    const state = this.pcs.get(id)?.connectionState;
    return !!attempt && Date.now() - attempt.at < 8000 && (state === "new" || state === "connecting");
  }

  private async offer(id: string) {
    try {
      const pc = this.connect(id);
      const attempt = crypto.randomUUID();
      this.attempts.set(id, { id: attempt, at: Date.now() });
      // Still ask for the other side's picture and sound when we send none.
      if (!this.local?.getVideoTracks().length) pc.addTransceiver("video", { direction: "recvonly" });
      if (!this.local?.getAudioTracks().length) pc.addTransceiver("audio", { direction: "recvonly" });
      await pc.setLocalDescription(await pc.createOffer());
      await this.gathered(pc);
      if (this.pcs.get(id) !== pc || !pc.localDescription) return;
      this.limit(pc);
      this.send([id], { type: "offer", attempt, sdp: pc.localDescription.sdp, ...this.flags });
    } catch {
      this.drop(id);
    }
  }

  private async answer(id: string, attempt: string, sdp: string) {
    try {
      const pc = this.connect(id);
      await pc.setRemoteDescription({ type: "offer", sdp });
      await pc.setLocalDescription(await pc.createAnswer());
      await this.gathered(pc);
      if (this.pcs.get(id) !== pc || !pc.localDescription) return;
      this.limit(pc);
      this.send([id], { type: "answer", attempt, sdp: pc.localDescription.sdp, ...this.flags });
    } catch {
      this.drop(id);
    }
  }

  // Signals collected from the server for this player.
  handle(signals: MafiaIncomingSignal[]) {
    if (!this.active) return;
    for (const { from, signal } of signals) {
      if (from === this.me || !this.players.includes(from)) continue;
      if (signal.type === "hello") {
        if (!this.offers(from)) this.send([from], { type: "ready" });
        else if (!this.offering(from)) void this.offer(from);
      } else if (signal.type === "ready") {
        if (this.offers(from) && !this.offering(from)) void this.offer(from);
      } else if (signal.type === "offer") {
        if (this.offers(from)) continue;
        void this.answer(from, signal.attempt, signal.sdp).then(() => this.patch(from, { cam: signal.cam, mic: signal.mic }));
      } else if (signal.type === "answer") {
        const pc = this.pcs.get(from);
        // Only the answer to the offer that is still current counts.
        if (pc?.signalingState === "have-local-offer" && this.attempts.get(from)?.id === signal.attempt) {
          pc.setRemoteDescription({ type: "answer", sdp: signal.sdp }).catch(() => this.drop(from));
          this.patch(from, { cam: signal.cam, mic: signal.mic });
        }
      } else if (signal.type === "state") {
        if (this.pcs.has(from)) this.patch(from, { cam: signal.cam, mic: signal.mic });
      } else if (signal.type === "bye") {
        this.drop(from);
      }
    }
  }

  // True while links are still being set up, when signals should be
  // collected more often.
  busy(): boolean {
    if (!this.active) return false;
    if (Date.now() - this.startedAt < 12_000) return true;
    return [...this.pcs.values()].some((pc) => pc.connectionState === "new" || pc.connectionState === "connecting");
  }

  // Asks for the microphone and camera and announces this player to the
  // table. Returns what was granted, or null if neither was.
  async start(): Promise<{ camera: boolean; microphone: boolean } | null> {
    if (this.active) return null;
    if (!navigator.mediaDevices?.getUserMedia) return null;
    let stream: MediaStream | null = null;
    for (const wanted of [{ audio: true, video: VIDEO }, { audio: true }, { video: VIDEO }] as MediaStreamConstraints[]) {
      try {
        stream = await navigator.mediaDevices.getUserMedia(wanted);
        break;
      } catch {
        // Try with less.
      }
    }
    if (!stream) return null;
    try {
      this.ice = (await mafiaCallConfig()).iceServers;
    } catch {
      stream.getTracks().forEach((t) => t.stop());
      return null;
    }
    this.local = stream;
    for (const track of stream.getVideoTracks()) track.addEventListener("ended", () => this.local === stream && this.onCameraLost());
    this.active = true;
    this.startedAt = Date.now();
    this.send(
      this.players.filter((id) => id !== this.me),
      { type: "hello" },
    );
    return { camera: stream.getVideoTracks().length > 0, microphone: stream.getAudioTracks().length > 0 };
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    this.send([...this.pcs.keys()], { type: "bye" });
    for (const pc of this.pcs.values()) pc.close();
    this.pcs.clear();
    this.retries.clear();
    this.attempts.clear();
    this.local?.getTracks().forEach((t) => t.stop());
    this.local = null;
    this.onPeers(() => ({}));
  }

  // Who is at the table now; links to anyone who has left are closed.
  setPlayers(ids: string[]) {
    this.players = ids;
    for (const id of [...this.pcs.keys()]) if (!ids.includes(id)) this.drop(id);
  }

  // Turns this player's own microphone and camera on or off. `heard` is
  // false while the game has them muted (the living, at night).
  setTracks(mic: boolean, cam: boolean, heard: boolean) {
    this.local?.getAudioTracks().forEach((t) => (t.enabled = mic && heard));
    this.local?.getVideoTracks().forEach((t) => (t.enabled = cam));
    if (this.active && (this.flags.cam !== cam || this.flags.mic !== mic)) this.send([...this.pcs.keys()], { type: "state", cam, mic });
    this.flags = { cam, mic };
  }
}

export function useMafiaCall(code: string, youId: string, playerIds: string[], heard: boolean) {
  const [peers, setPeers] = useState<Peers>({});
  // False once the camera has stopped on its own during the call.
  const [cameraLive, setCameraLive] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [call] = useState(
    () =>
      new MafiaCall(code, youId, setPeers, () => {
        setCameraLive(false);
        setCamOn(false);
        toast.message("Your camera stopped, so the others now see your character. Leave and rejoin the call to try it again.");
      }),
  );
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);

  const playerKey = playerIds.join(",");
  useEffect(() => {
    call.setPlayers(playerKey ? playerKey.split(",") : []);
  }, [call, playerKey]);

  useEffect(() => {
    call.setTracks(micOn, camOn, heard);
  }, [call, micOn, camOn, heard, localStream]);

  // Hang up when the page is left.
  useEffect(() => () => call.stop(), [call]);

  async function join() {
    if (starting || active) return;
    setStarting(true);
    try {
      const granted = await call.start();
      if (!granted) {
        toast.error("Couldn't reach your microphone or camera. Allow them for this site and try again.");
        return;
      }
      setLocalStream(call.local);
      setCameraLive(true);
      setCamOn(granted.camera);
      setMicOn(granted.microphone);
      setActive(true);
      if (!granted.camera) toast.message("No camera found, so you've joined with sound only.");
      else if (!granted.microphone) toast.message("No microphone found, so you've joined with video only.");
    } finally {
      setStarting(false);
    }
  }

  function leave() {
    call.stop();
    setActive(false);
    setLocalStream(null);
  }

  return {
    call,
    active,
    starting,
    peers,
    localStream,
    micOn,
    camOn,
    hasCamera: cameraLive && !!localStream?.getVideoTracks().length,
    hasMicrophone: !!localStream?.getAudioTracks().length,
    join,
    leave,
    toggleMic: () => setMicOn((v) => !v),
    toggleCam: () => setCamOn((v) => !v),
  };
}
