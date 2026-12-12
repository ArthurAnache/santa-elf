// Labels for the voice states (CLAUDE.md section 7). The /ecrans screens are in English by the
// owner's decision (2026-12-12); the voice persona and member A's panel stay French.
import type { ElfState } from "@/voice/useRealtimeElf";

export const ELF_STATE_LABEL: Record<ElfState, string> = {
  inactif: "Idle",
  connexion: "Calling the North Pole…",
  ecoute: "Listening",
  reflexion: "Thinking",
  parle: "Speaking",
  erreur: "Oops",
};
