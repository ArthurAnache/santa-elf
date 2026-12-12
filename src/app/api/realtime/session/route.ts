// Ephemeral token for the browser's Realtime (WebRTC) session.
// The real OPENAI_API_KEY never leaves the server.
import { NextResponse } from "next/server";
import { ELF_INSTRUCTIONS } from "@/voice/persona";
import { VOICE_TOOLS } from "@/voice/tools";

export const dynamic = "force-dynamic";

export async function GET() {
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
            transcription: { model: "gpt-4o-mini-transcribe", language: "fr" },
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
  return NextResponse.json({ client_secret: json.value, expires_at: json.expires_at, model });
}
