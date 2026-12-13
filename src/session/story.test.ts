import { describe, expect, it } from "vitest";
import type { Recipient, Recommendation } from "@/contracts";
import { MOCK_CART_RECORD, MOCK_CHOICE, MOCK_HISTORY, MOCK_OFFERS, MOCK_PRODUCT, MOCK_RECIPIENT, MOCK_RECOMMENDATION, MOCK_TARGET_DATE } from "@/mocks";
import { EMPTY_STORY, type PriceView, type Story, type StoryAction, applyEffect, cartOfShownProduct, defaultOffer, isRunning, stepsDone } from "./story";

const play = (actions: StoryAction[], from: Story = EMPTY_STORY) => actions.reduce(applyEffect, from);

// Member D's mocks have the shapes the story holds: a screen can swap one for the other.
const prices: PriceView = {
  produit: MOCK_PRODUCT,
  date_arrivee_cible: MOCK_TARGET_DATE,
  offres: MOCK_OFFERS,
  choix: MOCK_CHOICE,
  historique: MOCK_HISTORY,
  sources: [{ source: "Démonstration", ok: true }],
};
const recommendation: Recommendation = MOCK_RECOMMENDATION;

const full = play([
  { type: "destinataire", recipient: MOCK_RECIPIENT },
  { type: "raisonnement", texte: "Un. " },
  { type: "raisonnement", texte: "Deux." },
  { type: "recommandation", recommendation },
  { type: "boule_a_neige", url: "data:image/svg+xml;utf8,x", cadeau: "Télescope" },
  { type: "prix", data: prices },
  { type: "panier", data: MOCK_CART_RECORD },
]);

describe("story", () => {
  it("collects what the tools produce", () => {
    expect(full.recipient?.prenom).toBe("Léa");
    expect(full.reasoning).toBe("Un. Deux.");
    expect(full.recommendation?.propositions).toHaveLength(3);
    expect(full.globe).toEqual({ url: "data:image/svg+xml;utf8,x", cadeau: "Télescope" });
    expect(full.prices?.offres).toHaveLength(MOCK_OFFERS.length);
    expect(full.cart?.cart.statut).toBe("en_attente_validation");
  });

  it("tracks running tools, without duplicates", () => {
    const s = play([
      { type: "outil", nom: "comparer_prix", etat: "debut" },
      { type: "outil", nom: "comparer_prix", etat: "debut" },
    ]);
    expect(s.running).toEqual(["comparer_prix"]);
    expect(isRunning(s, "comparer_prix")).toBe(true);
    expect(isRunning(applyEffect(s, { type: "outil", nom: "comparer_prix", etat: "fin" }), "comparer_prix")).toBe(false);
  });

  it("a tool that starts again clears only what it replaces", () => {
    const again = applyEffect(full, { type: "outil", nom: "comparer_prix", etat: "debut" });
    expect(again.prices).toBeNull();
    expect(again.cart).not.toBeNull();
    const globe = applyEffect(full, { type: "outil", nom: "generer_boule_a_neige", etat: "debut" });
    expect(globe.globe).toEqual({ url: null, cadeau: "Télescope" });
    expect(applyEffect(full, { type: "outil", nom: "recommander_cadeaux", etat: "debut" }).reasoning).toBe("");
  });

  it("tells a search that found nothing from a search not made", () => {
    expect(EMPTY_STORY.pricesSearched).toBe(false);
    const searching = applyEffect(EMPTY_STORY, { type: "outil", nom: "comparer_prix", etat: "debut" });
    expect(searching.pricesSearched).toBe(false);
    const nothing = applyEffect(searching, { type: "outil", nom: "comparer_prix", etat: "fin" });
    expect(nothing.prices).toBeNull();
    expect(nothing.pricesSearched).toBe(true);
  });

  it("another recipient starts another story; the same one updated keeps it", () => {
    const same: Recipient = { ...MOCK_RECIPIENT, budget_max_eur: 150 };
    expect(applyEffect(full, { type: "destinataire", recipient: same }).cart).not.toBeNull();
    const other = applyEffect(full, { type: "destinataire", recipient: { ...MOCK_RECIPIENT, id: "autre", prenom: "Tom" } });
    expect(other.recipient?.prenom).toBe("Tom");
    expect(other.recommendation).toBeNull();
    expect(other.prices).toBeNull();
    expect(other.cart).toBeNull();
  });

  it("keeps the profile simulation with its recipient, and drops it with another one", () => {
    const sim = { simulation: true as const, personne: "Léa Martin", etapes: [], interets_ajoutes: ["photography"] };
    const s = play([{ type: "destinataire", recipient: MOCK_RECIPIENT }, { type: "profil_simule", data: sim }]);
    expect(s.profileSim).toEqual(sim);
    expect(play([{ type: "destinataire", recipient: { ...MOCK_RECIPIENT, id: "autre" } }], s).profileSim).toBeNull();
  });
  it("the cart step is done only once the user has validated", () => {
    expect(stepsDone(EMPTY_STORY)).toEqual({ profil: false, idees: false, boule: false, prix: false, panier: false });
    expect(stepsDone(full)).toEqual({ profil: true, idees: true, boule: true, prix: true, panier: false });
    const valide = applyEffect(full, { type: "panier_valide", record: { ...MOCK_CART_RECORD, cart: { ...MOCK_CART_RECORD.cart, statut: "valide" } } });
    expect(stepsDone(valide).panier).toBe(true);
  });

  it("restart forgets everything", () => {
    expect(applyEffect(full, { type: "recommencer" })).toEqual(EMPTY_STORY);
  });

  it("default offer: best compromise, else the first listed, else none", () => {
    expect(defaultOffer(prices)).toBe(MOCK_CHOICE.meilleur_compromis);
    const none = { ...prices, choix: { moins_cher_a_temps: null, meilleur_compromis: null, raison_compromis: null } };
    expect(defaultOffer(none)).toBe(MOCK_OFFERS[0]);
    expect(defaultOffer({ ...none, offres: [] })).toBeNull();
    expect(defaultOffer(null)).toBeNull();
  });

  it("remembers whether a screen or the voice made the last change", () => {
    const byScreen = applyEffect(EMPTY_STORY, { type: "outil", nom: "comparer_prix", etat: "debut", fromScreen: true });
    expect(byScreen.fromScreen).toBe(true);
    const byVoice = applyEffect(byScreen, { type: "outil", nom: "comparer_prix", etat: "fin" });
    expect(byVoice.fromScreen).toBe(false);
  });

  it("ties the cart to the product on the prices screen", () => {
    expect(cartOfShownProduct(full)).toBe(MOCK_CART_RECORD);
    expect(cartOfShownProduct({ cart: MOCK_CART_RECORD, prices: null })).toBe(MOCK_CART_RECORD);
    const otherProduct = { ...prices, produit: { produit_id: "demo:autre", titre: "Autre" } };
    expect(cartOfShownProduct({ cart: MOCK_CART_RECORD, prices: otherProduct })).toBeNull();
    expect(cartOfShownProduct({ cart: null, prices })).toBeNull();
  });
});
