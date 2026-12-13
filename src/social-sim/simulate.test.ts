import { describe, expect, it } from "vitest";
import { simulateProfileSearch } from "./simulate";

describe("profile search simulation (demo)", () => {
  it("always says it is a simulation", () => {
    expect(simulateProfileSearch("Léa", "Martin", []).simulation).toBe(true);
  });
  it("gives the same name the same fictional interests", () => {
    const a = simulateProfileSearch("Léa", "Martin", ["astronomie"]);
    expect(simulateProfileSearch("léa", "martin", ["astronomie"]).interets_ajoutes).toEqual(a.interets_ajoutes);
    expect(a.interets_ajoutes).toHaveLength(2);
    expect(new Set(a.interets_ajoutes).size).toBe(2);
    expect(a.etapes).toHaveLength(3);
    expect(a.etapes[0].texte).toContain("Léa Martin");
  });
  it("never repeats an interest the user said as a finding", () => {
    for (const prenom of ["Léa", "Noah", "Inès", "Tom", "Zoé", "Sam", "Ali", "Mia"]) {
      const sim = simulateProfileSearch(prenom, undefined, ["Photography", "jeux de société", "running"]);
      expect(sim.interets_ajoutes).not.toContain("photography");
      expect(sim.interets_ajoutes).not.toContain("board games");
      expect(sim.interets_ajoutes).not.toContain("running");
      expect(sim.personne).toBe(prenom);
    }
  });
  it("speaks French when asked", () => {
    const sim = simulateProfileSearch("Léa", "Martin", [], "fr");
    expect(sim.etapes[0].texte).toMatch(/profils publics/);
  });
});
