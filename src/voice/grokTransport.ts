// Grok Voice realtime session over a WebSocket (browser only).
// Ported from the client tested live on 2026-12-12 (lutin-vocal-pole/voice/public/voix.js); event names follow
// https://docs.x.ai/developers/model-capabilities/audio/speech-to-speech.md and the realtime reference.
//
// - Mic: 24 kHz PCM16 mono, base64 in input_audio_buffer.append (~100 ms per message). AudioWorklet, with a
//   ScriptProcessor fallback; if the browser refuses a 24 kHz context, a linear resampler converts.
// - session.update: instructions, tools, server_vad, 24 kHz PCM in and out.
// - Greeting: force_message (spoken word for word), so the AI disclosure is always the first sentence.
// - Barge-in: on input_audio_buffer.speech_started, stop playback at once, drop the rest of the interrupted
//   response and send conversation.item.truncate.
// - Function calls: collected per response (from function_call_arguments.done and response.done output),
//   all outputs sent, then ONE response.create, only after the current audio has finished playing
//   (doc guidance: avoids overlapping audio).

export type GrokSession = { token: string; model: string; voice: string };
export type GrokState = "connexion" | "ecoute" | "reflexion" | "parle";

export type GrokCallbacks = {
  onState: (s: GrokState) => void;
  /** User transcript; `text` is the whole line so far. */
  onUserText: (itemId: string, text: string, final: boolean) => void;
  onElfDelta: (itemId: string, delta: string) => void;
  /** End of an elf line; `transcript` replaces the accumulated text when given. */
  onElfDone: (itemId: string, transcript?: string) => void;
  /** The user spoke over the elf: playback was cut. */
  onInterrupted: () => void;
  /** Runs one tool and returns what the model reads. */
  runTool: (name: string, rawArgs: string) => Promise<unknown>;
  /** The session ended; `error` is set when it ended because of a failure. */
  onClosed: (error?: string) => void;
};

export type GrokOptions = { instructions: string; tools: unknown[]; greeting: string; keyterms?: string[] };

const RATE = 24000;
const CHUNK = RATE / 10;
const MAX_EARLY_CHUNKS = 30; // keep at most 3 s of mic audio captured before the session is ready
const PLAYBACK_WAIT_MAX_MS = 20_000;

type Ev = { type: string; [k: string]: unknown };
type Call = { name: string; arguments: string };

const WORKLET = `
class Cap extends AudioWorkletProcessor {
  process(inputs) { const c = inputs[0] && inputs[0][0]; if (c) this.port.postMessage(c.slice(0)); return true; }
}
registerProcessor("lutin-capture", Cap);`;

export function floatToPcm16Base64(f32: Float32Array): string {
  const bytes = new Uint8Array(f32.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < f32.length; i++) {
    const s = Math.max(-1, Math.min(1, f32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function pcm16Base64ToFloat(b64: string): Float32Array<ArrayBuffer> {
  const bin = atob(b64);
  const n = bin.length >> 1;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
    if (v >= 0x8000) v -= 0x10000;
    out[i] = v / 32768;
  }
  return out;
}

/** Linear resampler, stateful across chunks. */
export function makeResampler(inRate: number, outRate: number): (x: Float32Array) => Float32Array {
  if (inRate === outRate) return (x) => x;
  const step = inRate / outRate;
  let pos = 0;
  let last = 0;
  return (x) => {
    const out: number[] = [];
    while (pos < x.length) {
      const i = Math.floor(pos);
      const f = pos - i;
      const a = i === 0 ? last : x[i - 1];
      out.push(a + (x[i] - a) * f);
      pos += step;
    }
    pos -= x.length;
    if (x.length) last = x[x.length - 1];
    return Float32Array.from(out);
  };
}

const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));

export class GrokTransport {
  private ws: WebSocket | null = null;
  private ac: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private src: MediaStreamAudioSourceNode | null = null;
  private node: AudioNode | null = null;
  private out: GainNode | null = null;
  private ended = false;
  private ready = false;
  private early: Float32Array[] = [];
  private acc = new Float32Array(0);
  private playing = new Set<AudioBufferSourceNode>();
  private playHead = 0;
  private itemStart = new Map<string, { start: number; responseId: string }>();
  private lastItem: string | null = null;
  private dropped = new Set<string>();
  private activeResponse: string | null = null;
  private userSpeaking = false;
  private elfSeen = new Set<string>(); // response ids that produced elf transcript
  private greetingPending = true;
  private calls = new Map<string, Map<string, Call>>();
  private handledCalls = new Set<string>();
  private drainWaiters: (() => void)[] = [];

  constructor(
    private session: GrokSession,
    private cb: GrokCallbacks,
    private opts: GrokOptions,
  ) {}

  /** Never rejects: failures end the session through onClosed(error). */
  async start(): Promise<void> {
    try {
      this.cb.onState("connexion");
      // Mic and socket in parallel (doc best practice); audio is buffered until the session is ready.
      const mic = this.startMic();
      this.openSocket();
      await mic;
    } catch (e) {
      const err = e as Error;
      this.finish(err.name === "NotAllowedError" ? "Micro refusé : autorisez le micro pour parler au lutin." : err.message);
    }
  }

  stop(): void {
    this.finish();
  }

  // ---------- mic ----------
  private async startMic() {
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    if (this.ended) return this.stream.getTracks().forEach((t) => t.stop());
    let ac: AudioContext | null = null;
    try {
      ac = new AudioContext({ sampleRate: RATE });
      this.src = ac.createMediaStreamSource(this.stream); // Firefox may refuse a sample-rate mismatch
    } catch {
      void ac?.close();
      ac = new AudioContext();
      this.src = ac.createMediaStreamSource(this.stream);
    }
    this.ac = ac;
    if (ac.state === "suspended") await ac.resume().catch(() => {});
    const resample = makeResampler(ac.sampleRate, RATE);
    const onFrame = (f32: Float32Array) => this.capture(resample(f32));
    try {
      const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
      await ac.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      const w = new AudioWorkletNode(ac, "lutin-capture");
      w.port.onmessage = (e: MessageEvent<Float32Array>) => onFrame(e.data);
      this.node = w;
    } catch {
      const sp = ac.createScriptProcessor(4096, 1, 1);
      sp.onaudioprocess = (e) => onFrame(new Float32Array(e.inputBuffer.getChannelData(0)));
      this.node = sp;
    }
    // Muted route so the graph runs without echoing the mic to the speakers.
    const mute = ac.createGain();
    mute.gain.value = 0;
    this.src.connect(this.node).connect(mute).connect(ac.destination);
    this.out = ac.createGain();
    this.out.connect(ac.destination);
  }

  private capture(f32: Float32Array) {
    if (this.ended) return;
    const merged = new Float32Array(this.acc.length + f32.length);
    merged.set(this.acc);
    merged.set(f32, this.acc.length);
    let off = 0;
    while (merged.length - off >= CHUNK) {
      const chunk = merged.subarray(off, off + CHUNK);
      off += CHUNK;
      if (this.ready) this.send({ type: "input_audio_buffer.append", audio: floatToPcm16Base64(chunk) });
      else if (this.early.length < MAX_EARLY_CHUNKS) this.early.push(chunk.slice());
    }
    this.acc = merged.slice(off);
  }

  // ---------- socket ----------
  private send(obj: object) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(obj));
  }

  private openSocket() {
    const url = `wss://api.x.ai/v1/realtime?model=${encodeURIComponent(this.session.model)}`;
    const ws = new WebSocket(url, [`xai-client-secret.${this.session.token}`]);
    this.ws = ws;
    ws.onopen = () => {
      this.send({
        type: "session.update",
        session: {
          voice: this.session.voice,
          instructions: this.opts.instructions,
          turn_detection: { type: "server_vad" },
          audio: {
            // No language_hint: the elf must understand both French and English.
            input: { format: { type: "audio/pcm", rate: RATE }, transcription: { keyterms: this.opts.keyterms ?? [] } },
            output: { format: { type: "audio/pcm", rate: RATE } },
          },
          tools: this.opts.tools,
        },
      });
    };
    ws.onmessage = (m) => {
      if (typeof m.data !== "string") return;
      let ev: Ev;
      try {
        ev = JSON.parse(m.data) as Ev;
      } catch {
        return;
      }
      this.onEvent(ev).catch((e) => console.error("[grok] event", ev.type, e));
    };
    ws.onerror = () => {
      if (!this.ended) console.error("[grok] WebSocket error");
    };
    ws.onclose = (e) => {
      if (this.ended) return;
      this.finish(e.code === 1000 || e.code === 1005 ? undefined : `Connexion vocale fermée (code ${e.code})`);
    };
  }

  private async onEvent(ev: Ev) {
    const rid = str(ev.response_id);
    switch (ev.type) {
      case "session.updated":
        if (this.ready) return;
        this.ready = true;
        for (const c of this.early) this.send({ type: "input_audio_buffer.append", audio: floatToPcm16Base64(c) });
        this.early = [];
        this.send({
          type: "conversation.item.create",
          item: { type: "force_message", role: "assistant", interruptible: false, content: [{ type: "output_text", text: this.opts.greeting }] },
        });
        this.cb.onState("ecoute");
        return;

      case "input_audio_buffer.speech_started":
        this.userSpeaking = true;
        this.bargeIn();
        this.cb.onState("ecoute");
        return;
      case "input_audio_buffer.speech_stopped":
        this.userSpeaking = false;
        this.cb.onState("reflexion");
        return;

      case "conversation.item.input_audio_transcription.updated": // cumulative, only with grok-transcribe
        this.cb.onUserText(str(ev.item_id), str(ev.transcript), false);
        return;
      case "conversation.item.input_audio_transcription.completed":
        this.cb.onUserText(str(ev.item_id), str(ev.transcript).trim(), true);
        return;

      case "response.created":
        this.activeResponse = str((ev.response as { id?: string } | undefined)?.id) || "?";
        return;

      case "response.output_audio.delta":
      case "response.audio.delta":
        if (this.dropped.has(rid)) return;
        this.play(str(ev.delta), str(ev.item_id), rid);
        return;

      case "response.output_audio_transcript.delta":
      case "response.output_text.delta":
      case "response.text.delta":
        if (this.dropped.has(rid)) return;
        this.elfSeen.add(rid);
        this.greetingPending = false;
        this.cb.onElfDelta(str(ev.item_id), str(ev.delta));
        return;
      case "response.output_audio_transcript.done":
        if (this.dropped.has(rid)) return; // keep only what was heard before the barge-in
        this.elfSeen.add(rid);
        this.greetingPending = false;
        this.cb.onElfDone(str(ev.item_id), typeof ev.transcript === "string" ? ev.transcript : undefined);
        return;

      case "response.function_call_arguments.done":
        this.queueCall(rid, str(ev.call_id), str(ev.name), str(ev.arguments));
        return;

      case "response.done":
        return this.onResponseDone((ev.response ?? {}) as { id?: string; output?: Ev[] });

      case "error": {
        // Most errors are recoverable and the session stays open (ex. a truncate after the audio ended).
        const err = ev.error as { code?: string; message?: string } | undefined;
        console.warn("[grok] server error:", err?.code, err?.message);
        return;
      }
    }
  }

  private queueCall(rid: string, callId: string, name: string, args: string) {
    if (!callId || this.handledCalls.has(callId)) return;
    if (!this.calls.has(rid)) this.calls.set(rid, new Map());
    this.calls.get(rid)!.set(callId, { name, arguments: args || "{}" });
  }

  private async onResponseDone(resp: { id?: string; output?: Ev[] }) {
    const rid = str(resp.id);
    if (!rid || this.activeResponse === rid) this.activeResponse = null;
    // Transcript events missing for the greeting: show its text anyway.
    if (this.greetingPending && !this.elfSeen.has(rid)) {
      this.greetingPending = false;
      this.cb.onElfDelta("greeting", this.opts.greeting);
      this.cb.onElfDone("greeting");
    }
    for (const it of resp.output ?? []) {
      if (it.type === "function_call") this.queueCall(rid, str(it.call_id), str(it.name), str(it.arguments));
    }
    const calls = this.calls.get(rid);
    this.calls.delete(rid);
    if (!calls?.size) {
      if (!this.playing.size && !this.userSpeaking) this.cb.onState("ecoute");
      return;
    }
    this.cb.onState("reflexion");
    // Parallel tool calls: resolve all, send every output, then a single response.create.
    await Promise.all(
      [...calls].map(async ([callId, c]) => {
        this.handledCalls.add(callId);
        const forModel = await this.cb.runTool(c.name, c.arguments);
        this.send({ type: "conversation.item.create", item: { type: "function_call_output", call_id: callId, output: JSON.stringify(forModel) } });
      }),
    );
    if (this.ended) return;
    await this.waitForPlayback();
    if (this.ended || this.activeResponse || this.userSpeaking) return; // VAD already started a new turn
    this.send({ type: "response.create" });
  }

  // ---------- playback ----------
  private play(b64: string, itemId: string, responseId: string) {
    if (!this.ac || !this.out || !b64) return;
    const f32 = pcm16Base64ToFloat(b64);
    if (!f32.length) return;
    const buf = this.ac.createBuffer(1, f32.length, RATE);
    buf.copyToChannel(f32, 0);
    const node = this.ac.createBufferSource();
    node.buffer = buf;
    node.connect(this.out);
    const at = Math.max(this.ac.currentTime + 0.02, this.playHead);
    node.start(at);
    this.playHead = at + buf.duration;
    if (itemId && !this.itemStart.has(itemId)) this.itemStart.set(itemId, { start: at, responseId });
    this.lastItem = itemId || this.lastItem;
    this.playing.add(node);
    node.onended = () => {
      this.playing.delete(node);
      if (!this.playing.size) {
        this.drained();
        if (!this.userSpeaking && !this.activeResponse) this.cb.onState("ecoute");
      }
    };
    this.cb.onState("parle");
  }

  private bargeIn() {
    if (!this.playing.size || !this.ac) return;
    const item = this.lastItem ? this.itemStart.get(this.lastItem) : undefined;
    if (item && this.lastItem) {
      this.dropped.add(item.responseId);
      const ms = Math.max(0, Math.round((this.ac.currentTime - item.start) * 1000));
      this.send({ type: "conversation.item.truncate", item_id: this.lastItem, content_index: 0, audio_end_ms: ms });
    }
    for (const n of this.playing) {
      n.onended = null;
      try {
        n.stop();
      } catch {}
    }
    this.playing.clear();
    this.playHead = 0;
    this.drained();
    this.cb.onInterrupted();
  }

  private drained() {
    const waiters = this.drainWaiters;
    this.drainWaiters = [];
    waiters.forEach((w) => w());
  }

  private waitForPlayback(): Promise<void> {
    if (!this.playing.size) return Promise.resolve();
    return new Promise((resolve) => {
      const t = setTimeout(resolve, PLAYBACK_WAIT_MAX_MS);
      this.drainWaiters.push(() => {
        clearTimeout(t);
        resolve();
      });
    });
  }

  // ---------- teardown ----------
  private finish(error?: string) {
    if (this.ended) return;
    this.ended = true;
    for (const n of this.playing) {
      n.onended = null;
      try {
        n.stop();
      } catch {}
    }
    this.playing.clear();
    this.drained();
    try {
      this.node?.disconnect();
      this.src?.disconnect();
    } catch {}
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ac?.close().catch(() => {});
    if (this.ws && this.ws.readyState <= WebSocket.OPEN) {
      try {
        this.ws.close(1000);
      } catch {}
    }
    this.cb.onClosed(error);
  }
}
