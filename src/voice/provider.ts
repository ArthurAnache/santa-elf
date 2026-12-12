// Which realtime voice engine the session route uses.
// VOICE_PROVIDER=grok|openai forces it; otherwise Grok Voice when XAI_API_KEY is set, else OpenAI Realtime.

export type VoiceProvider = "grok" | "openai";

export const GROK_REALTIME_URL = "wss://api.x.ai/v1/realtime";
export const GROK_DEFAULT_MODEL = "grok-voice-latest";
export const GROK_DEFAULT_VOICE = "eve";

export function pickVoiceProvider(env: Record<string, string | undefined>): VoiceProvider {
  const forced = env.VOICE_PROVIDER?.trim().toLowerCase();
  if (forced === "grok" || forced === "openai") return forced;
  return env.XAI_API_KEY?.trim() ? "grok" : "openai";
}

/** What GET /api/realtime/session returns. `client_secret` is kept for the OpenAI path (unchanged). */
export type RealtimeSession =
  | { provider: "grok"; token: string; expires_at: number; model: string; voice: string }
  | { provider: "openai"; client_secret: string; expires_at: number; model: string };
