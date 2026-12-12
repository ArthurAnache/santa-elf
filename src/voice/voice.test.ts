import { describe, expect, it } from "vitest";
import { floatToPcm16Base64, makeResampler, pcm16Base64ToFloat } from "./grokTransport";
import { ELF_GREETING_TEXT, ELF_INSTRUCTIONS, greetingLang } from "./persona";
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
  it("greets in the browser language, French by default", () => {
    expect(greetingLang("en-US")).toBe("en");
    expect(greetingLang("fr-FR")).toBe("fr");
    expect(greetingLang("pt-BR")).toBe("fr");
    expect(greetingLang(undefined)).toBe("fr");
  });
  it("says it is an AI in the first sentence of each greeting", () => {
    expect(ELF_GREETING_TEXT.fr.split(/[.?!]/)[0]).toMatch(/intelligence artificielle/);
    expect(ELF_GREETING_TEXT.en.split(/[.?!]/)[0]).toMatch(/\bAI\b/);
  });
  it("keeps the absolute rules and the language rule", () => {
    expect(ELF_INSTRUCTIONS).toContain("Interdits absolus");
    expect(ELF_INSTRUCTIONS).toMatch(/langue que parle l'utilisateur/);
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
