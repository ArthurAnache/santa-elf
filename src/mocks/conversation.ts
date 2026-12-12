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
  { state: "parle", afterMs: 400, line: { id: "l1", role: "lutin", final: true, texte: "Hello! I'm the North Pole Elf, an artificial intelligence. Who are you looking for a gift for?" } },
  { state: "ecoute", afterMs: 2600, line: { id: "u1", role: "utilisateur", final: true, texte: "For my niece Léa. She loves stargazing and drawing." } },
  { state: "parle", afterMs: 2600, line: { id: "l2", role: "lutin", final: true, texte: "Lovely! What's your budget, and when does it need to arrive?" } },
  { state: "ecoute", afterMs: 2200, line: { id: "u2", role: "utilisateur", final: true, texte: "A hundred euros at most, and it has to arrive before 23 December." } },
  { state: "parle", afterMs: 2400, line: { id: "l3", role: "lutin", final: false, interrompu: true, texte: "Perfect, a hundred euros by the twenty-third. Is there anything I should av…" } },
  { state: "ecoute", afterMs: 1600, line: { id: "u3", role: "utilisateur", final: true, texte: "No perfume, and she already has binoculars." } },
  { state: "reflexion", afterMs: 2200 },
];

/** Grok reasoning, streamed chunk by chunk while the elf is in "reflexion". */
export const MOCK_REASONING_CHUNKS: string[] = [
  "Profile: Léa, astronomy and drawing. ",
  "Budget €100, arriving by 23 December at the latest. ",
  "She already has binoculars: a beginner telescope builds on that without a duplicate. ",
  "Perfume is ruled out. ",
  "For drawing, a watercolour set stays under budget. ",
  "Something to share: a cooperative game, but I don't know if she likes games, so lower confidence. ",
  "I check that each idea fits the budget, shipping included. ",
  "Three ideas kept.",
];
