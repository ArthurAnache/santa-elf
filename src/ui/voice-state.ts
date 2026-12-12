// French labels for the voice states (CLAUDE.md section 7).
import type { ElfState } from "@/voice/useRealtimeElf";

export const ELF_STATE_LABEL: Record<ElfState, string> = {
  inactif: "En veille",
  connexion: "Connexion au Pôle…",
  ecoute: "J'écoute",
  reflexion: "Je réfléchis",
  parle: "Je parle",
  erreur: "Oups",
};
