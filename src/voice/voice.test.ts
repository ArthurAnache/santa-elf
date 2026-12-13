import { describe, expect, it } from "vitest";
import { floatToPcm16Base64, makeResampler, pcm16Base64ToFloat } from "./grokTransport";
import { ELF_GREETING_TEXT, ELF_INSTRUCTIONS, elfInstructions, greetingLang } from "./persona";
import { pickVoiceProvider } from "./provider";
import { VOICE_TOOLS } from "./tools";

describe("pickVoiceProvider", () => {
  it("defaults to grok when XAI_API_KEY is set, else openai", () => {
    expect(pickVoiceProvider({ XAI_API_KEY: "x" })).toBe("grok");
    expect(pickVoiceProvider({ XAI_API_KEY: "  " })).toBe("openai");
    expect(pickVoiceProvider({})).toBe("openai");
  });
  it("VOICE_PROVIDER forces the engine", () => {
    expect(pickVoiceProvider({ VOICE_PROVIDER: "openai", XAI_API_KEY: "x" })).toBe("openai");
    expect(pickVoiceProvider({ VOICE_PROVIDER: "GROK" })).toBe("grok");
    expect(pickVoiceProvider({ VOICE_PROVIDER: "other", XAI_API_KEY: "x" })).toBe("grok");
  });
});

describe("persona", () => {
  it("greets in English by default, whatever the browser language", () => {
    expect(greetingLang("fr-FR")).toBe("en");
    expect(greetingLang(undefined)).toBe("en");
  });
  it("French elf: greets in the browser language, French by default", () => {
    expect(greetingLang("en-US", "fr")).toBe("en");
    expect(greetingLang("fr-FR", "fr")).toBe("fr");
    expect(greetingLang("pt-BR", "fr")).toBe("fr");
    expect(greetingLang(undefined, "fr")).toBe("fr");
  });
  it("says it is an AI in the first sentence of each greeting", () => {
    expect(ELF_GREETING_TEXT.fr.split(/[.?!]/)[0]).toMatch(/intelligence artificielle/);
    expect(ELF_GREETING_TEXT.en.split(/[.?!]/)[0]).toMatch(/\bAI\b/);
  });
  it("keeps the absolute rules and the language rule", () => {
    expect(ELF_INSTRUCTIONS).toContain("Interdits absolus");
    expect(ELF_INSTRUCTIONS).toMatch(/tu parles toujours en anglais/);
    expect(ELF_INSTRUCTIONS).toMatch(/redit alors que tu es une IA/);
    expect(elfInstructions("fr")).toMatch(/langue que parle l'utilisateur/);
    expect(elfInstructions("fr")).toContain("Interdits absolus");
  });
  it("has no validation tool", () => {
    expect(VOICE_TOOLS.map((t) => t.name)).not.toContain("valider_panier");
    expect(VOICE_TOOLS.every((t) => !/valid(e|ate)_/.test(t.name))).toBe(true);
  });
});

describe("PCM16 helpers", () => {
  it("round-trips samples within one quantization step", () => {
    const x = Float32Array.from([0, 0.5, -0.5, 1, -1, 0.25]);
    const y = pcm16Base64ToFloat(floatToPcm16Base64(x));
    expect(y.length).toBe(x.length);
    x.forEach((v, i) => expect(Math.abs(y[i] - v)).toBeLessThan(1 / 32000));
  });
  it("clips out-of-range samples", () => {
    const y = pcm16Base64ToFloat(floatToPcm16Base64(Float32Array.from([2, -2])));
    expect(y[0]).toBeCloseTo(32767 / 32768, 5);
    expect(y[1]).toBe(-1);
  });
  it("resamples 48 kHz to 24 kHz at half the length across chunks", () => {
    const r = makeResampler(48000, 24000);
    const total = [r(new Float32Array(480)), r(new Float32Array(480))].reduce((n, c) => n + c.length, 0);
    expect(total).toBe(480);
    const same = makeResampler(24000, 24000);
    const c = new Float32Array(10);
    expect(same(c)).toBe(c);
  });
});

import { type Offre, type PricesResponse, type ProductsResponse, type Tried, droppedWords, pickBest, priceBriefForModel, retainedOffer } from "./priceBrief";

const offre = (o: Partial<Offre> = {}): Offre => ({
  produit_id: "demo:1",
  vendeur: "Boutique",
  total_eur: 30,
  source_nom: "eBay",
  date_releve_iso: "2026-12-12T10:00:00.000Z",
  date_arrivee_estimee: "2026-12-18",
  date_limite_commande: "2026-12-19",
  jours_de_marge: 4,
  dans_budget: true,
  a_temps: true,
  ...o,
});
const prices = (offres: Offre[], extra: Partial<PricesResponse> = {}): PricesResponse => ({
  offres,
  choix: { meilleur_compromis: offres.find((o) => o.dans_budget && o.a_temps) ?? null },
  date_arrivee_cible: "2026-12-24",
  ...extra,
});
const tried = (id: string, o: Offre): Tried => {
  const prix = prices([o]);
  return { produit: { produit_id: id, titre: `Produit ${id}`, source_nom: "eBay" }, prix, offre: retainedOffer(prix) };
};
const products = (extra: Partial<ProductsResponse> = {}): ProductsResponse => ({
  produits: [{ produit_id: "a", titre: "Produit a", source_nom: "eBay" }],
  requete_utilisee: "echarpe laine",
  ...extra,
});

describe("comparer_prix brief", () => {
  it("uses C's offre_retenue when present, else derives the flags", () => {
    const late = offre({ a_temps: false, jours_de_marge: -1 });
    expect(retainedOffer(prices([late]))).toMatchObject({ trop_tard: true, hors_budget: false });
    const given = { ...offre({ vendeur: "C" }), hors_budget: false, trop_tard: false };
    expect(retainedOffer(prices([late], { offre_retenue: given }))?.vendeur).toBe("C");
    expect(retainedOffer(prices([], { offre_retenue: null }))).toBeNull();
  });

  it("prefers an offer in budget and on time over the first product", () => {
    const t = [tried("a", offre({ dans_budget: false, total_eur: 20 })), tried("b", offre({ total_eur: 45 }))];
    expect(pickBest(t)?.produit.produit_id).toBe("b");
  });

  it("then prefers on time over in budget, then the cheapest", () => {
    const t = [tried("late", offre({ a_temps: false, total_eur: 10 })), tried("over", offre({ dans_budget: false, total_eur: 60 }))];
    expect(pickBest(t)?.produit.produit_id).toBe("over");
    const cheap = [tried("x", offre({ total_eur: 40 })), tried("y", offre({ total_eur: 35 }))];
    expect(pickBest(cheap)?.produit.produit_id).toBe("y");
  });

  it("finds the dropped words, preferring C's mots_retires", () => {
    expect(droppedWords("Écharpe en laine bleue", products({ requete_utilisee: "echarpe laine" }))).toEqual(["en", "bleue"]);
    expect(droppedWords("x", products({ mots_retires: ["bleue"] }))).toEqual(["bleue"]);
    expect(droppedWords("x", products({ requete_utilisee: null }))).toEqual([]);
  });

  it("gives the model price, source, reading date, flags and order-by date", () => {
    const out = priceBriefForModel("echarpe laine", products({ requete_originale: "echarpe laine" }), [tried("a", offre())]);
    expect(out).toMatchObject({
      trouve: true,
      requete_elargie: false,
      requete_originale: "echarpe laine",
      requete_utilisee: "echarpe laine",
      offre: { produit_id: "demo:1", vendeur: "Boutique", total_eur: 30, source: "eBay", releve_le: "2026-12-12", date_limite_commande: "2026-12-19", hors_budget: false, trop_tard: false },
      alternative: null,
    });
  });

  it("flags a broadened search and offers an alternative with a different problem", () => {
    const t = [tried("late", offre({ produit_id: "late", a_temps: false, jours_de_marge: -2 })), tried("over", offre({ produit_id: "over", dans_budget: false }))];
    const out = priceBriefForModel("echarpe laine bleue", products({ requete_elargie: true, mots_retires: ["bleue"] }), t);
    expect(out).toMatchObject({ requete_elargie: true, mots_retires: ["bleue"], offre: { produit_id: "over", hors_budget: true } });
    expect((out as { alternative: { produit_id: string; trop_tard: boolean } }).alternative).toMatchObject({ produit_id: "late", trop_tard: true });
  });

  it("says nothing was found instead of inventing an offer", () => {
    expect(priceBriefForModel("licorne", products({ produits: [], requete_utilisee: null }), [])).toMatchObject({ trouve: false });
    expect(priceBriefForModel("x", products(), [{ ...tried("a", offre()), offre: null }])).toMatchObject({ trouve: false });
  });
});

import { MAX_RESULTS_SHOWN, priceEffectData } from "./priceBrief";

describe("comparer_prix UI effect: search hits with images", () => {
  it("adds up to 6 full search hits, retained product included, and keeps the prices", () => {
    const hits = Array.from({ length: 8 }, (_, i) => ({
      produit_id: `p${i}`,
      titre: `Produit ${i}`,
      source_nom: "eBay",
      image_url: `https://i.example/p${i}.jpg`,
      ...(i === 1 ? { illustration: "🧸" } : {}),
    }));
    const best = tried("p0", offre({ produit_id: "p0" }));
    best.produit = hits[0];
    const data = priceEffectData(best, products({ produits: hits }));
    expect(data.resultats).toHaveLength(MAX_RESULTS_SHOWN);
    expect(data.resultats[0]).toEqual(hits[0]);
    expect(data.resultats[1]).toMatchObject({ illustration: "🧸", image_url: "https://i.example/p1.jpg" });
    expect(data.produit.produit_id).toBe("p0");
    expect(data.offres).toEqual(best.prix.offres);
    expect(data.date_arrivee_cible).toBe("2026-12-24");
  });

  it("sends nothing about images to the model", () => {
    const hit = { produit_id: "a", titre: "Produit a", source_nom: "eBay", image_url: "https://i.example/a.jpg", illustration: "🎁" };
    const t = tried("a", offre());
    t.produit = hit;
    const out = JSON.stringify(priceBriefForModel("plaid", products({ produits: [hit] }), [t]));
    expect(out).not.toMatch(/image_url|illustration|i\.example|🎁/);
  });
});

describe("persona: « Où le trouver » web results", () => {
  it("presents web-search pages as unverified and keeps prices and cart on authorized sources", () => {
    expect(ELF_INSTRUCTIONS).toContain("Où le trouver");
    expect(ELF_INSTRUCTIONS).toMatch(/à vérifier sur la\s+page du marchand/);
    expect(ELF_INSTRUCTIONS).toMatch(/jamais comme vérifiés/);
    expect(ELF_INSTRUCTIONS).toMatch(/en stock ou arrivera à temps/);
    expect(ELF_INSTRUCTIONS).toMatch(/ne lis jamais une adresse web/);
    expect(ELF_INSTRUCTIONS).toMatch(/uniquement des sources autorisées/);
    expect(ELF_INSTRUCTIONS).toContain("Interdits absolus");
  });
});

import { distanceKm } from "@/geo/distance";
import type { LieuUtilisateur, LieuVendeur } from "@/geo/types";

describe("comparer_prix brief: where the seller ships from", () => {
  const lyon: LieuVendeur = {
    libelle: "Lyon, France",
    pays: "FR",
    ville: "Lyon",
    precision: "ville",
    point: { lat: 45.764, lon: 4.8357 },
    source_nom: "eBay",
    date_releve_iso: "2026-12-12T10:00:00.000Z",
  };
  const paris: LieuUtilisateur = {
    libelle: "Paris",
    precision: "ville",
    point: { lat: 48.8566, lon: 2.3522 },
    source_nom: "OpenStreetMap Nominatim",
    date_releve_iso: "2026-12-12T10:00:00.000Z",
  };
  type Brief = { offre: Record<string, unknown> };
  const brief = (o: Offre, user: LieuUtilisateur | null) => (priceBriefForModel("plaid", products(), [tried("a", o)], user) as Brief).offre;

  it("gives the published location and the straight-line distance when both points exist", () => {
    const o = brief(offre({ lieu_vendeur: lyon }), paris);
    expect(o.expedie_depuis).toEqual({ libelle: "Lyon, France", precision: "ville", source_nom: "eBay" });
    expect(o.distance_km).toBe(distanceKm(paris.point, lyon.point!));
    expect(o.distance_km).toBeGreaterThan(380);
    expect(o.distance_km).toBeLessThan(400);
  });

  it("gives the location without a distance when the user has no place, or the seller no point", () => {
    const noUser = brief(offre({ lieu_vendeur: lyon }), null);
    expect(noUser.expedie_depuis).toMatchObject({ libelle: "Lyon, France" });
    expect("distance_km" in noUser).toBe(false);
    const noPoint = brief(offre({ lieu_vendeur: { ...lyon, point: undefined } }), paris);
    expect(noPoint.expedie_depuis).toBeDefined();
    expect("distance_km" in noPoint).toBe(false);
  });

  it("says nothing about location when the source publishes none (never 0, never null)", () => {
    const o = brief(offre(), paris);
    expect("expedie_depuis" in o).toBe(false);
    expect("distance_km" in o).toBe(false);
    expect(JSON.stringify(o)).not.toMatch(/expedie_depuis|distance_km/);
  });
});
