"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { mafiaTablePath, type MafiaIncomingSignal, type MafiaSignal } from "@/lib/games/mafia";

// The table's voice and video call. Every player on the call links straight
// to every other player's browser; the server only carries the few setup
// messages each pair needs to find one another (see mafia_signals).

export type MafiaCallPeer = { stream: MediaStream | null; connected: boolean; cam: boolean; mic: boolean; failed?: boolean };
type Peers = Record<string, MafiaCallPeer>;

// Keep each video stream small because it is sent to each peer.
const VIDEO: MediaTrackConstraints = { width: { ideal: 320 }, height: { ideal: 240 }, frameRate: { ideal: 15, max: 20 } };
const MAX_VIDEO_BITRATE = 150_000;
// Retry links whose offer or answer never arrived.
const LINK_TIMEOUT_MS = 18_000;
const RETRIES = 2;
const HELLO_RETRY_MS = [2_000, 6_000, 12_000];

class MafiaCall {
  active = false;
  relay = false;
  local: MediaStream | null = null;
  private pcs = new Map<string, RTCPeerConnection>();
  private ice: RTCIceServer[] = [];
  private queuedIce = new Map<string, { attempt: string; candidates: RTCIceCandidateInit[] }>();
  private generation = 0;
  private retries = new Map<string, number>();
  // For each link this player offered: which attempt is current, and when it began.
  private attempts = new Map<string, { id: string; at: number }>();
  private remoteSessions = new Map<string, string>();
  private helloTimers: ReturnType<typeof setTimeout>[] = [];
  private session = "";
  private callUrl: string;
  private startedAt = 0;
  private flags = { cam: true, mic: true };

  constructor(
    code: string,
    private me: string,
    private players: string[],
    private onPeers: (update: (peers: Peers) => Peers) => void,
    // Called if the camera stops on its own (unplugged, or taken by another app).
    private onCameraLost: () => void,
  ) {
    this.callUrl = `${mafiaTablePath(code)}/call`;
  }

  private send(to: string[], signal: MafiaSignal) {
    if (to.length === 0) return Promise.resolve(true);
    return fetch(this.callUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ toIds: to, signal }),
      keepalive: signal.type === "bye",
    }).then((response) => response.ok).catch(() => {
      // A lost setup message only delays that one link; the retry covers it.
      return false;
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
    this.attempts.delete(id);
    this.queuedIce.delete(id);
    this.patch(id, null);
  }

  // Of any two players, the one whose id sorts first makes the offer.
  private offers(to: string) {
    return this.me < to;
  }

  private connect(id: string, attempt: string): RTCPeerConnection {
    this.pcs.get(id)?.close();
    const pc = new RTCPeerConnection({ iceServers: this.ice });
    this.pcs.set(id, pc);
    this.attempts.set(id, { id: attempt, at: Date.now() });
    this.patch(id, { connected: false, failed: false, stream: null });
    for (const track of this.local?.getTracks() ?? []) pc.addTrack(track, this.local!);
    const inbound = new MediaStream();
    pc.ontrack = ({ track }) => {
      if (this.pcs.get(id) !== pc) return;
      inbound.addTrack(track);
      this.patch(id, { stream: new MediaStream(inbound.getTracks()) });
    };
    // Send late TURN candidates too. The answer can arrive before candidate
    // gathering completes, especially on networks using a TCP/TLS relay.
    const outgoing: RTCIceCandidateInit[] = [];
    let flush: ReturnType<typeof setTimeout> | undefined;
    pc.onicecandidate = ({ candidate }) => {
      if (this.pcs.get(id) !== pc || !candidate?.candidate) return;
      outgoing.push(candidate.toJSON());
      flush ??= setTimeout(() => {
        flush = undefined;
        if (this.pcs.get(id) !== pc) return;
        while (outgoing.length > 0) this.send([id], { type: "ice", attempt, candidates: outgoing.splice(0, 32) });
      }, 150);
    };
    if (this.offers(id)) {
      setTimeout(() => {
        if (this.active && this.pcs.get(id) === pc && pc.connectionState !== "connected") this.retry(id, pc);
      }, LINK_TIMEOUT_MS);
    }
    pc.onconnectionstatechange = () => {
      if (this.pcs.get(id) !== pc) return;
      if (pc.connectionState === "connected") {
        this.retries.delete(id);
        this.patch(id, { connected: true, failed: false });
      } else if (pc.connectionState === "failed" || pc.connectionState === "disconnected") {
        this.patch(id, { connected: false });
        setTimeout(() => {
          if (this.active && this.pcs.get(id) === pc && pc.connectionState !== "connected") this.retry(id, pc);
        }, 3000);
      }
    };
    return pc;
  }

  private retry(id: string, pc: RTCPeerConnection) {
    const tries = this.retries.get(id) ?? 0;
    if (this.pcs.get(id) !== pc) return;
    if (!this.offers(id) || tries >= RETRIES) {
      this.patch(id, { connected: false, failed: true });
      return;
    }
    this.retries.set(id, tries + 1);
    void this.offer(id);
  }

  private flushIce(id: string, attempt: string, pc: RTCPeerConnection) {
    const queued = this.queuedIce.get(id);
    if (this.pcs.get(id) !== pc || !pc.remoteDescription || queued?.attempt !== attempt) return;
    this.queuedIce.delete(id);
    for (const candidate of queued.candidates) {
      void pc.addIceCandidate(candidate).catch(() => {});
    }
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
    return state === "connected" || (!!attempt && Date.now() - attempt.at < LINK_TIMEOUT_MS && (state === "new" || state === "connecting"));
  }

  private async offer(id: string) {
    const attempt = crypto.randomUUID();
    const pc = this.connect(id, attempt);
    try {
      // Still ask for the other side's picture and sound when we send none.
      if (!this.local?.getVideoTracks().length) pc.addTransceiver("video", { direction: "recvonly" });
      if (!this.local?.getAudioTracks().length) pc.addTransceiver("audio", { direction: "recvonly" });
      await pc.setLocalDescription(await pc.createOffer());
      if (this.pcs.get(id) !== pc || !pc.localDescription) return;
      this.limit(pc);
      this.send([id], { type: "offer", attempt, sdp: pc.localDescription.sdp, ...this.flags });
    } catch {
      if (this.pcs.get(id) === pc) this.drop(id);
    }
  }

  private async answer(id: string, attempt: string, sdp: string) {
    if (this.attempts.get(id)?.id === attempt) return;
    const pc = this.connect(id, attempt);
    try {
      await pc.setRemoteDescription({ type: "offer", sdp });
      this.flushIce(id, attempt, pc);
      await pc.setLocalDescription(await pc.createAnswer());
      if (this.pcs.get(id) !== pc || !pc.localDescription) return;
      this.limit(pc);
      this.send([id], { type: "answer", attempt, sdp: pc.localDescription.sdp, ...this.flags });
    } catch {
      if (this.pcs.get(id) === pc) this.drop(id);
    }
  }

  private announce() {
    return this.send(this.players.filter((id) => id !== this.me && !this.pcs.has(id)), { type: "hello", session: this.session });
  }

  // Signals collected from the server for this player.
  handle(signals: MafiaIncomingSignal[]) {
    if (!this.active) return;
    for (const { from, signal } of signals) {
      if (from === this.me || !this.players.includes(from)) continue;
      if ((signal.type === "hello" || signal.type === "ready") && signal.session) {
        const previous = this.remoteSessions.get(from);
        if (previous && signal.session !== previous) {
          this.drop(from);
          this.retries.delete(from);
        }
        this.remoteSessions.set(from, signal.session);
      }
      if (signal.type === "hello") {
        if (!this.offers(from)) this.send([from], { type: "ready", session: this.session });
        else if (!this.offering(from)) void this.offer(from);
      } else if (signal.type === "ready") {
        if (this.offers(from) && !this.offering(from)) void this.offer(from);
      } else if (signal.type === "offer") {
        if (this.offers(from)) continue;
        void this.answer(from, signal.attempt, signal.sdp);
        this.patch(from, { cam: signal.cam, mic: signal.mic });
      } else if (signal.type === "answer") {
        const pc = this.pcs.get(from);
        // Only the answer to the offer that is still current counts.
        if (pc?.signalingState === "have-local-offer" && this.attempts.get(from)?.id === signal.attempt) {
          void pc.setRemoteDescription({ type: "answer", sdp: signal.sdp })
            .then(() => this.flushIce(from, signal.attempt, pc))
            .catch(() => { if (this.pcs.get(from) === pc) this.drop(from); });
          this.patch(from, { cam: signal.cam, mic: signal.mic });
        }
      } else if (signal.type === "ice") {
        if (this.offers(from) && this.attempts.get(from)?.id !== signal.attempt) continue;
        const previous = this.queuedIce.get(from);
        const candidates = previous?.attempt === signal.attempt ? previous.candidates : [];
        this.queuedIce.set(from, { attempt: signal.attempt, candidates: [...candidates, ...signal.candidates].slice(0, 128) });
        const pc = this.pcs.get(from);
        if (pc && this.attempts.get(from)?.id === signal.attempt) this.flushIce(from, signal.attempt, pc);
      } else if (signal.type === "state") {
        if (this.pcs.has(from)) this.patch(from, { cam: signal.cam, mic: signal.mic });
      } else if (signal.type === "bye") {
        const current = this.remoteSessions.get(from);
        if (!current || current === signal.session) this.drop(from);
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
  async start(heard: boolean): Promise<{ camera: boolean; microphone: boolean } | null> {
    if (this.active) return null;
    if (!navigator.mediaDevices?.getUserMedia || typeof RTCPeerConnection === "undefined") {
      throw new Error("Open Mafia in a browser that supports calls over HTTPS.");
    }
    const generation = this.generation;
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
      const response = await fetch(this.callUrl, { cache: "no-store" });
      if (response.status === 401) throw new Error("Your game session expired. Refresh the page to rejoin.");
      if (response.status === 403) throw new Error("Take a seat at the table to join the call.");
      if (!response.ok) throw new Error("Couldn't connect to the call. Try again.");
      const config = (await response.json()) as { iceServers: RTCIceServer[]; relay: boolean };
      this.ice = config.iceServers;
      this.relay = config.relay;
    } catch (error) {
      stream.getTracks().forEach((t) => t.stop());
      throw error;
    }
    if (this.generation !== generation) {
      stream.getTracks().forEach((track) => track.stop());
      return null;
    }
    this.local = stream;
    stream.getAudioTracks().forEach((track) => { track.enabled = heard; });
    this.flags = { cam: stream.getVideoTracks().length > 0, mic: stream.getAudioTracks().length > 0 };
    for (const track of stream.getVideoTracks()) track.addEventListener("ended", () => this.local === stream && this.onCameraLost());
    this.session = crypto.randomUUID();
    this.active = true;
    this.startedAt = Date.now();
    void this.announce();
    // A lost hello or ready leaves no peer connection for the link timer to retry.
    this.helloTimers = HELLO_RETRY_MS.map((ms) => setTimeout(() => { void this.announce(); }, ms));
    return { camera: stream.getVideoTracks().length > 0, microphone: stream.getAudioTracks().length > 0 };
  }

  stop() {
    this.generation++;
    if (!this.active) return;
    this.active = false;
    for (const timer of this.helloTimers) clearTimeout(timer);
    this.helloTimers = [];
    this.send([...this.pcs.keys()], { type: "bye", session: this.session });
    for (const pc of this.pcs.values()) pc.close();
    this.pcs.clear();
    this.retries.clear();
    this.attempts.clear();
    this.remoteSessions.clear();
    this.queuedIce.clear();
    this.local?.getTracks().forEach((t) => t.stop());
    this.local = null;
    this.onPeers(() => ({}));
  }

  // Who is at the table now; links to anyone who has left are closed.
  setPlayers(ids: string[]) {
    this.players = ids;
    for (const id of [...this.pcs.keys()]) if (!ids.includes(id)) this.drop(id);
    for (const id of this.remoteSessions.keys()) if (!ids.includes(id)) this.remoteSessions.delete(id);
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
      new MafiaCall(code, youId, playerIds, setPeers, () => {
        setCameraLive(false);
        setCamOn(false);
        toast.message("Your camera stopped, so the others now see your character. Leave and rejoin the call to try it again.");
      }),
  );
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);

  useEffect(() => {
    call.setTracks(micOn, camOn, heard);
  }, [call, micOn, camOn, heard, localStream]);

  // Hang up when the page is left.
  useEffect(() => () => call.stop(), [call]);

  async function join() {
    if (starting || active) return;
    setStarting(true);
    try {
      const granted = await call.start(heard);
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
    } catch (error) {
      toast.error(error instanceof Error && !(error instanceof TypeError) ? error.message : "Couldn't connect to the call. Try again.");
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
