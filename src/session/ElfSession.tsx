"use client";
// One voice connection and one gift story for the whole app. The provider sits in the root layout,
// so both survive navigation between screens: a screen only reads from useElfSession().
//
// Two ways move the story forward, and both run the same tools (src/voice/toolRunner.ts):
//   - the voice: the elf calls a tool, its effects are dispatched here;
//   - a screen: chooseIdea() and prepareCart() run the same tools from a button.
// Neither can validate a cart. Validation is validateCart() in src/ui/cart-api.ts, called by the
// "Valider" button after its confirmation dialog; cartFetch only copies the answer into the story.

import { type ReactNode, createContext, useCallback, useContext, useMemo, useReducer, useRef, useState } from "react";
import type { VoiceToolName } from "@/contracts";
import { runTool } from "@/voice/toolRunner";
import { type ElfState, type TranscriptLine, useRealtimeElf } from "@/voice/useRealtimeElf";
import { EMPTY_STORY, type Story, applyEffect, defaultOffer, isRunning } from "./story";

export type ElfSession = {
  voice: {
    state: ElfState;
    lines: TranscriptLine[];
    error: string | null;
    /** Tools that answered with a mock because their route is not built yet. */
    mockTools: string[];
    start: () => void;
    stop: () => void;
  };
  story: Story;
  isRunning: (nom: VoiceToolName) => boolean;
  /** The user picks one of the three ideas on screen: snow globe, then price comparison. */
  chooseIdea: (cadeau: string) => Promise<void>;
  /** Prepares the cart (waiting for validation) from an offer on screen; default: the retained offer. */
  prepareCart: (offre?: { produit_id: string; vendeur: string }) => Promise<void>;
  /** fetch for validateCart(cartId, cartFetch): same request, and the validated cart lands in the story. */
  cartFetch: typeof fetch;
  /** Last error of a screen action, in French, or null. */
  actionError: string | null;
  /** Rehearsal: plays the whole tool sequence without the microphone, against the same routes. */
  replay: () => Promise<void>;
  /** Forgets the story (the voice connection is left as it is). */
  restart: () => void;
};

const Context = createContext<ElfSession | null>(null);

const VALIDATE_ROUTE = /^\/api\/carts\/[^/]+\/validate$/;

// Rehearsal pace: in a conversation the elf speaks between two tools, which leaves each screen
// the time to be seen. The rehearsal has no voice, so it waits instead.
// globe: the image takes about 5 s when it was not drawn ahead, then the screen reveals it.
const REHEARSAL_PAUSE_MS = { ideas: 7000, globe: 11000, prices: 7000 };
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function ElfSessionProvider({ children }: { children: ReactNode }) {
  const [story, dispatch] = useReducer(applyEffect, EMPTY_STORY);
  const [actionError, setActionError] = useState<string | null>(null);
  const voice = useRealtimeElf(dispatch);
  // Actions read the latest story without being re-created on every effect.
  const latest = useRef(story);
  latest.current = story;

  /** Runs one tool from the UI; a tool failure comes back as { erreur } and is shown, not thrown. */
  const run = useCallback(async (nom: VoiceToolName, args: Record<string, unknown>, fromScreen = false) => {
    const out = await runTool(nom, JSON.stringify(args), fromScreen ? (effect) => dispatch({ ...effect, fromScreen: true }) : dispatch);
    const erreur = (out.forModel as { erreur?: string } | null)?.erreur;
    if (erreur) setActionError(erreur);
    return erreur ? null : out.forModel;
  }, []);

  // Number of screen actions in flight: stops a second start (React runs mount effects twice in
  // dev). Their effects are marked fromScreen, which the story keeps (story.fromScreen).
  const screenActions = useRef(0);
  const asScreenAction = useCallback(async (action: () => Promise<void>) => {
    if (screenActions.current > 0) return;
    screenActions.current += 1;
    try {
      await action();
    } finally {
      screenActions.current -= 1;
    }
  }, []);

  const chooseIdea = useCallback(
    async (cadeau: string) => {
      const s = latest.current;
      if (!s.recipient) return setActionError("Dites d'abord au lutin pour qui est le cadeau.");
      if (isRunning(s, "generer_boule_a_neige") || isRunning(s, "comparer_prix")) return;
      const recipientId = s.recipient.id;
      await asScreenAction(async () => {
        setActionError(null);
        // Same order as the voice (persona, step 4): the globe first, then the prices.
        await run("generer_boule_a_neige", { cadeau }, true);
        await run("comparer_prix", { recipient_id: recipientId, cadeau }, true);
      });
    },
    [run, asScreenAction],
  );

  const prepareCart = useCallback(
    async (offre?: { produit_id: string; vendeur: string }) => {
      const s = latest.current;
      const chosen = offre ?? defaultOffer(s.prices);
      if (!s.recipient || !chosen) return setActionError("Aucune offre à mettre au panier pour l'instant.");
      if (isRunning(s, "preparer_panier")) return;
      const args = { recipient_id: s.recipient.id, produit_id: chosen.produit_id, vendeur: chosen.vendeur };
      await asScreenAction(async () => {
        setActionError(null);
        await run("preparer_panier", args, true);
      });
    },
    [run, asScreenAction],
  );

  const cartFetch = useCallback<typeof fetch>(async (input, init) => {
    const res = await fetch(input, init);
    if (res.ok && init?.method === "POST" && VALIDATE_ROUTE.test(String(input))) {
      res
        .clone()
        .json()
        .then((record) => dispatch({ type: "panier_valide", record }))
        .catch(() => {}); // the caller reads the same body and reports a bad answer itself
    }
    return res;
  }, []);

  const rehearse = useCallback(async () => {
    setActionError(null);
    const out = await run("ajouter_destinataire", {
      prenom: "Léa",
      nom_famille: "Martin", // fictional person; the name only feeds the on-screen simulation
      budget_max_eur: 120,
      date_limite_livraison: "2026-12-22",
      centres_interet: ["astronomie", "randonnée"],
      a_eviter: ["parfum"],
    });
    const id = (out as { recipient_id?: string } | null)?.recipient_id;
    if (!id) return;
    await run("recommander_cadeaux", { recipient_id: id });
    await pause(REHEARSAL_PAUSE_MS.ideas);
    await run("generer_boule_a_neige", { cadeau: "Télescope d'initiation 70 mm" });
    await pause(REHEARSAL_PAUSE_MS.globe);
    // Same shape the model reads (priceBriefForModel): the retained offer carries produit_id and vendeur.
    const prix = (await run("comparer_prix", { recipient_id: id, cadeau: "télescope" })) as { offre?: { produit_id: string; vendeur: string } } | null;
    if (!prix?.offre) return;
    await pause(REHEARSAL_PAUSE_MS.prices);
    await run("preparer_panier", { recipient_id: id, produit_id: prix.offre.produit_id, vendeur: prix.offre.vendeur });
  }, [run]);

  const replaying = useRef(false);
  const replay = useCallback(async () => {
    if (replaying.current) return; // a second click must not start a second sequence
    replaying.current = true;
    try {
      await rehearse();
    } finally {
      replaying.current = false;
    }
  }, [rehearse]);

  const restart = useCallback(() => {
    setActionError(null);
    dispatch({ type: "recommencer" });
  }, []);

  const session = useMemo<ElfSession>(
    () => ({ voice, story, isRunning: (nom) => isRunning(story, nom), chooseIdea, prepareCart, cartFetch, actionError, replay, restart }),
    [voice, story, chooseIdea, prepareCart, cartFetch, actionError, replay, restart],
  );
  return <Context.Provider value={session}>{children}</Context.Provider>;
}

export function useElfSession(): ElfSession {
  const session = useContext(Context);
  if (!session) throw new Error("useElfSession must be used under ElfSessionProvider");
  return session;
}
