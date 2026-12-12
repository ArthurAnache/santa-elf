// Mock live conversation: transcript lines and Grok reasoning chunks, replayed on a timeline.
// Types come from the voice module so the screen plugs into useRealtimeElf unchanged.

import type { ElfState, TranscriptLine } from "@/voice/useRealtimeElf";

export type MockTurn = {
  /** State shown while this turn plays. */
  state: ElfState;
  /** Delay before this turn starts, in ms. */
  afterMs: number;
  line?: TranscriptLine;
};

export const MOCK_TURNS: MockTurn[] = [
  { state: "parle", afterMs: 400, line: { id: "l1", role: "lutin", final: true, texte: "Bonjour ! Je suis le Lutin du Pôle, une intelligence artificielle. Pour qui cherches-tu un cadeau ?" } },
  { state: "ecoute", afterMs: 2600, line: { id: "u1", role: "utilisateur", final: true, texte: "Pour ma nièce Léa, elle adore regarder les étoiles et dessiner." } },
  { state: "parle", afterMs: 2600, line: { id: "l2", role: "lutin", final: true, texte: "Joli ! Quel budget veux-tu y mettre, et pour quand ?" } },
  { state: "ecoute", afterMs: 2200, line: { id: "u2", role: "utilisateur", final: true, texte: "Cent euros maximum, il faut que ça arrive avant le 23 décembre." } },
  { state: "parle", afterMs: 2400, line: { id: "l3", role: "lutin", final: false, interrompu: true, texte: "Parfait, je note cent euros et le vingt-trois. Y a-t-il quelque chose qu'il faut év…" } },
  { state: "ecoute", afterMs: 1600, line: { id: "u3", role: "utilisateur", final: true, texte: "Pas de parfum, et elle a déjà des jumelles." } },
  { state: "reflexion", afterMs: 2200 },
];

/** Grok reasoning, streamed chunk by chunk while the elf is in "reflexion". */
export const MOCK_REASONING_CHUNKS: string[] = [
  "Profil : Léa, astronomie et dessin. ",
  "Budget 100 €, arrivée au plus tard le 23 décembre. ",
  "Elle a déjà des jumelles : un télescope d'initiation prolonge ce goût sans doublon. ",
  "Le parfum est exclu. ",
  "Pour le dessin, un coffret d'aquarelle reste sous le budget. ",
  "Une idée à partager : un jeu coopératif, mais je ne sais pas si elle aime jouer, confiance plus faible. ",
  "Je vérifie que chaque idée tient dans le budget, frais de port compris. ",
  "Trois idées retenues.",
];
