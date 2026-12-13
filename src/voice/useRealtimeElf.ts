"use client";
// Realtime voice session. GET /api/realtime/session says which engine to use:
// - grok (default): Grok Voice over a WebSocket, see grokTransport.ts.
// - openai (fallback): OpenAI Realtime API over WebRTC (GA interface). SDP offer to /v1/realtime/calls,
//   audio both ways on the peer connection, events on the "oai-events" data channel.
// Both engines share the same state, transcript lines and tool runner.

import { useCallback, useEffect, useRef, useState } from "react";
import { GrokTransport } from "./grokTransport";
import { ELF_GREETING_TEXT, ELF_INSTRUCTIONS, elfGreetingPrompt, greetingLang } from "./persona";
import type { RealtimeSession } from "./provider";
import { type UiEffect, runTool } from "./toolRunner";
import { VOICE_TOOLS } from "./tools";

export type ElfState = "inactif" | "connexion" | "ecoute" | "reflexion" | "parle" | "erreur";

export type TranscriptLine = {
  id: string;
  role: "utilisateur" | "lutin";
  texte: string;
  final: boolean;
  interrompu?: boolean;
};

type ServerEvent = { type: string; [k: string]: unknown };

export function useRealtimeElf(onEffect?: (e: UiEffect) => void) {
  const [state, setState] = useState<ElfState>("inactif");
  const [lines, setLines] = useState<TranscriptLine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [mockTools, setMockTools] = useState<string[]>([]);
  const pc = useRef<RTCPeerConnection | null>(null);
  const dc = useRef<RTCDataChannel | null>(null);
  const mic = useRef<MediaStream | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const speaking = useRef(false);
  const grok = useRef<GrokTransport | null>(null);
  const effectRef = useRef(onEffect);
  effectRef.current = onEffect;

  const send = useCallback((event: object) => {
    if (dc.current?.readyState === "open") dc.current.send(JSON.stringify(event));
  }, []);

  const upsert = useCallback((id: string, role: TranscriptLine["role"], update: (prev: string) => string, final = false) => {
    setLines((ls) => {
      const i = ls.findIndex((l) => l.id === id);
      if (i === -1) return [...ls, { id, role, texte: update(""), final }];
      const copy = [...ls];
      copy[i] = { ...copy[i], texte: update(copy[i].texte), final: final || copy[i].final };
      return copy;
    });
  }, []);

  /** Runs a tool for either engine; returns what the model reads. */
  const execTool = useCallback(async (name: string, args: string) => {
    setState("reflexion");
    const result = await runTool(name, args, (e) => effectRef.current?.(e));
    if (result.mock) setMockTools((t) => (t.includes(name) ? t : [...t, name]));
    return result.forModel;
  }, []);

  const markInterrupted = useCallback(() => {
    setLines((ls) => ls.map((l) => (l.role === "lutin" && !l.final ? { ...l, final: true, interrompu: true } : l)));
  }, []);

  const handleToolCall = useCallback(
    async (name: string, callId: string, args: string) => {
      const forModel = await execTool(name, args);
      send({ type: "conversation.item.create", item: { type: "function_call_output", call_id: callId, output: JSON.stringify(forModel) } });
      send({ type: "response.create" });
    },
    [execTool, send],
  );

  const onEvent = useCallback(
    (ev: ServerEvent) => {
      switch (ev.type) {
        case "input_audio_buffer.speech_started":
          // Barge-in: the server cancels the current answer (interrupt_response) and
          // truncates its audio. We mark the elf's unfinished line as interrupted.
          if (speaking.current) markInterrupted();
          setState("ecoute");
          break;
        case "input_audio_buffer.speech_stopped":
          setState("reflexion");
          break;
        case "conversation.item.input_audio_transcription.delta":
          upsert(String(ev.item_id), "utilisateur", (p) => p + String(ev.delta ?? ""));
          break;
        case "conversation.item.input_audio_transcription.completed":
          upsert(String(ev.item_id), "utilisateur", () => String(ev.transcript ?? ""), true);
          break;
        case "response.output_audio_transcript.delta":
          upsert(String(ev.item_id), "lutin", (p) => p + String(ev.delta ?? ""));
          break;
        case "response.output_audio_transcript.done":
          upsert(String(ev.item_id), "lutin", () => String(ev.transcript ?? ""), true);
          break;
        case "output_audio_buffer.started":
          speaking.current = true;
          setState("parle");
          break;
        case "output_audio_buffer.stopped":
        case "output_audio_buffer.cleared":
          speaking.current = false;
          setState("ecoute");
          break;
        case "response.function_call_arguments.done":
          void handleToolCall(String(ev.name), String(ev.call_id), String(ev.arguments ?? "{}"));
          break;
        case "error":
          console.error("[realtime]", ev);
          setError(String((ev.error as { message?: string })?.message ?? "Erreur temps réel"));
          break;
      }
    },
    [handleToolCall, markInterrupted, upsert],
  );

  const stop = useCallback(() => {
    const g = grok.current;
    grok.current = null;
    g?.stop();
    dc.current?.close();
    pc.current?.close();
    mic.current?.getTracks().forEach((t) => t.stop());
    dc.current = null;
    pc.current = null;
    mic.current = null;
    speaking.current = false;
    setState("inactif");
  }, []);

  const start = useCallback(async () => {
    setError(null);
    setState("connexion");
    try {
      const session = await fetch("/api/realtime/session").then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.erreur ?? `HTTP ${r.status}`);
        return j as RealtimeSession;
      });
      const lang = greetingLang(navigator.language);

      if (session.provider === "grok") {
        const transport = new GrokTransport(
          session,
          {
            onState: setState,
            onUserText: (id, text, final) => {
              if (text) upsert(id, "utilisateur", () => text, final);
            },
            onElfDelta: (id, delta) => upsert(id, "lutin", (p) => p + delta),
            onElfDone: (id, transcript) => upsert(id, "lutin", (p) => transcript ?? p, true),
            onInterrupted: markInterrupted,
            runTool: execTool,
            onClosed: (err) => {
              if (grok.current !== transport) return; // stopped by the user: stop() already reset the state
              grok.current = null;
              setState(err ? "erreur" : "inactif");
              if (err) setError(err);
            },
          },
          { instructions: ELF_INSTRUCTIONS, tools: VOICE_TOOLS, greeting: ELF_GREETING_TEXT[lang], keyterms: ["Valider", "Confirm", "Lutin", "Pôle"] },
        );
        grok.current = transport;
        await transport.start();
        return;
      }

      const peer = new RTCPeerConnection();
      pc.current = peer;
      audio.current ??= Object.assign(document.createElement("audio"), { autoplay: true });
      peer.ontrack = (e) => {
        audio.current!.srcObject = e.streams[0];
      };
      mic.current = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      mic.current.getTracks().forEach((t) => peer.addTrack(t, mic.current!));

      const channel = peer.createDataChannel("oai-events");
      dc.current = channel;
      channel.onmessage = (m) => onEvent(JSON.parse(m.data) as ServerEvent);
      channel.onopen = () => {
        setState("reflexion");
        // The elf speaks first and says it is an AI.
        send({ type: "response.create", response: { instructions: elfGreetingPrompt(lang) } });
      };

      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      const sdp = await fetch("https://api.openai.com/v1/realtime/calls", {
        method: "POST",
        body: offer.sdp,
        headers: { Authorization: `Bearer ${session.client_secret}`, "Content-Type": "application/sdp" },
      });
      if (!sdp.ok) throw new Error(`Connexion vocale refusée (HTTP ${sdp.status})`);
      await peer.setRemoteDescription({ type: "answer", sdp: await sdp.text() });
    } catch (e) {
      stop();
      setState("erreur");
      setError((e as Error).message);
    }
  }, [execTool, markInterrupted, onEvent, send, stop, upsert]);

  useEffect(() => stop, [stop]);

  return { state, lines, error, mockTools, start, stop };
}
