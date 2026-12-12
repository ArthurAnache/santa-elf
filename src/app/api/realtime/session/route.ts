// Ephemeral token for the browser's realtime voice session.
// Grok Voice (default when XAI_API_KEY is set): xAI client secret, the browser opens a WebSocket.
// OpenAI Realtime (fallback): ephemeral key for the WebRTC session.
// VOICE_PROVIDER=grok|openai forces the engine. The real API keys never leave the server and are never logged.
import { NextResponse } from "next/server";
import { ELF_INSTRUCTIONS } from "@/voice/persona";
import { GROK_DEFAULT_MODEL, GROK_DEFAULT_VOICE, pickVoiceProvider } from "@/voice/provider";
import { VOICE_TOOLS } from "@/voice/tools";

export const dynamic = "force-dynamic";

export async function GET() {
  return pickVoiceProvider(process.env) === "grok" ? grokSession() : openaiSession();
}

// Grok Voice: the client secret only authenticates the WebSocket. Instructions and tools are sent by the
// browser in session.update (xAI binds only model/reasoning to the secret).
async function grokSession() {
  const key = process.env.XAI_API_KEY?.trim();
  if (!key) return NextResponse.json({ erreur: "XAI_API_KEY manquante (voir l'Environment 1Password santa-elf)" }, { status: 500 });

  const model = process.env.XAI_VOICE_MODEL ?? GROK_DEFAULT_MODEL;
  let res: Response;
  try {
    res = await fetch("https://api.x.ai/v1/realtime/client_secrets", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ expires_after: { seconds: 300 } }),
      signal: AbortSignal.timeout(10_000),
    });
  } catch (e) {
    console.error("[realtime] xAI unreachable", (e as Error).name);
    return NextResponse.json({ erreur: "Le service vocal Grok est injoignable" }, { status: 502 });
  }
  const text = await res.text();
  let json: { value?: string; expires_at?: number } = {};
  try {
    json = JSON.parse(text);
  } catch {}
  if (!res.ok || !json.value) {
    // xAI's error text only; a success body (it holds the token) is never logged.
    console.error("[realtime] xAI session failed", res.status, res.ok ? "no value" : text.slice(0, 300));
    return NextResponse.json({ erreur: `Grok a refusé la session (HTTP ${res.status})` }, { status: 502 });
  }
  return NextResponse.json({
    provider: "grok",
    token: json.value,
    expires_at: json.expires_at,
    model,
    voice: process.env.XAI_VOICE ?? GROK_DEFAULT_VOICE,
  });
}

async function openaiSession() {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return NextResponse.json({ erreur: "OPENAI_API_KEY manquante (voir l'Environment 1Password santa-elf)" }, { status: 500 });

  const model = process.env.OPENAI_REALTIME_MODEL ?? "gpt-realtime";
  const res = await fetch("https://api.openai.com/v1/realtime/client_secrets", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      expires_after: { anchor: "created_at", seconds: 600 },
      session: {
        type: "realtime",
        model,
        instructions: ELF_INSTRUCTIONS,
        tools: VOICE_TOOLS,
        tool_choice: "auto",
        audio: {
          input: {
            // No language: auto-detect, the elf speaks French or English.
            transcription: { model: "gpt-4o-mini-transcribe" },
            // Server VAD: the model stops talking when the user starts (barge-in).
            turn_detection: { type: "server_vad", interrupt_response: true, create_response: true, silence_duration_ms: 500 },
          },
          output: { voice: process.env.OPENAI_REALTIME_VOICE ?? "marin" },
        },
      },
    }),
  });
  if (!res.ok) {
    console.error("[realtime] session failed", res.status, await res.text());
    return NextResponse.json({ erreur: `OpenAI a refusé la session (HTTP ${res.status})` }, { status: 502 });
  }
  const json = (await res.json()) as { value: string; expires_at: number };
  return NextResponse.json({ provider: "openai", client_secret: json.value, expires_at: json.expires_at, model });
}
