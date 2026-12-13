// Snow globe image: the chosen gift drawn inside a snow globe by Grok image generation
// (xAI official API, POST /v1/images/generations). Contract with D: POST /api/images/snowglobe.
// Assumptions:
// - Only the gift idea is sent (rule 7): never the recipient's name, age or anything said about them.
// - The picture is imagined, not a photo of a product: every screen that shows it says so (rule 6).
// - xAI's image URLs are temporary, so we ask for the bytes (b64_json), keep them in memory and
//   serve them ourselves (GET /api/images/snowglobe/:id). A server restart forgets them.
// The key comes from env only and is never logged.

import { singleton } from "@/lib/singleton";

const URL_IMAGES = "https://api.x.ai/v1/images/generations";
export const DEFAULT_IMAGE_MODEL = "grok-imagine-image";
const TIMEOUT_MS = 45_000; // measured: 5.5 to 6.3 s per image (4 calls, 3 of them at once)
/** Images kept in memory (1024 x 1024 JPEG, about 0.3 MB each); the oldest is dropped first. */
const MAX_KEPT = 40;

export class SnowGlobeError extends Error {
  constructor(message: string, public status: 502 | 503 | 504) {
    super(message);
  }
}

export type SnowGlobeImage = { bytes: Uint8Array; mime: string };

const cleanGift = (cadeau: string) => cadeau.trim().replace(/\s+/g, " ");

/** Pure: the prompt for one gift. No text in the picture: a model that writes the name misspells it. */
export function snowGlobePrompt(cadeau: string): string {
  return [
    "A handcrafted glass snow globe on a carved berry-red wooden base, centred, seen from the front, filling most of the frame.",
    `Inside the glass stands the object itself, unwrapped and clearly recognisable, as a charming miniature: ${cleanGift(cadeau)}.`,
    "It rests on fresh snow, with small snowflakes floating around it.",
    "Warm golden light, deep night-blue background with soft bokeh, cosy storybook illustration, rich detail.",
    "No gift box, no wrapping paper, no label, no text, no letters, no numbers, no logo, no brand name, no people.",
  ].join(" ");
}

/** The image type from its first bytes (the API does not always say it). */
export function mimeOf(bytes: Uint8Array): string {
  if (bytes[0] === 0x89 && bytes[1] === 0x50) return "image/png";
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[8] === 0x57 && bytes[9] === 0x45) return "image/webp";
  return "image/jpeg";
}

type Deps = { fetch: typeof fetch; apiKey: () => string | undefined; model: () => string; newId: () => string };
type XaiImages = { data?: { b64_json?: string | null; mime_type?: string | null }[] };

export class SnowGlobes {
  private images = new Map<string, SnowGlobeImage>(); // insertion order = age
  private byGift = new Map<string, Promise<string>>();
  constructor(private deps: Deps) {}

  /** The id of the image for a gift. Identical requests share one call; a failure is not kept. */
  generate(cadeau: string): Promise<string> {
    const key = cleanGift(cadeau).toLowerCase();
    const known = this.byGift.get(key);
    if (known) return known;
    const id = this.call(cadeau);
    this.byGift.set(key, id);
    id.catch(() => this.byGift.delete(key));
    return id;
  }

  get(id: string): SnowGlobeImage | undefined {
    return this.images.get(id);
  }

  private async call(cadeau: string): Promise<string> {
    const key = this.deps.apiKey();
    if (!key) throw new SnowGlobeError("Génération d'image indisponible", 503);
    let res: Response;
    try {
      res = await this.deps.fetch(URL_IMAGES, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: this.deps.model(), prompt: snowGlobePrompt(cadeau), n: 1, response_format: "b64_json", aspect_ratio: "1:1" }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (e) {
      const name = (e as Error)?.name;
      if (name === "TimeoutError" || name === "AbortError")
        throw new SnowGlobeError("L'image a pris trop de temps. Réessayez.", 504);
      throw new SnowGlobeError("La génération de l'image a échoué.", 502);
    }
    if (!res.ok) {
      console.error(`snowglobe: xAI images answered HTTP ${res.status}`); // status only: no key, no body
      throw new SnowGlobeError("La génération de l'image a échoué.", 502);
    }
    const json = (await res.json().catch(() => ({}))) as XaiImages;
    const b64 = json.data?.[0]?.b64_json;
    if (!b64) throw new SnowGlobeError("La génération de l'image a échoué.", 502);
    const bytes = new Uint8Array(Buffer.from(b64, "base64"));
    if (bytes.length === 0) throw new SnowGlobeError("La génération de l'image a échoué.", 502);
    const id = this.deps.newId();
    this.images.set(id, { bytes, mime: json.data?.[0]?.mime_type || mimeOf(bytes) });
    this.forgetOldest();
    return id;
  }

  private forgetOldest() {
    while (this.images.size > MAX_KEPT) {
      const oldest = this.images.keys().next().value as string;
      this.images.delete(oldest);
      // Its gift must be drawn again next time, not answered with a dead id.
      for (const [gift, id] of this.byGift) void id.then((x) => x === oldest && this.byGift.delete(gift), () => undefined);
    }
  }
}

export function createSnowGlobes(deps: Partial<Deps> = {}): SnowGlobes {
  return new SnowGlobes({
    fetch: deps.fetch ?? ((...a) => fetch(...a)),
    apiKey: deps.apiKey ?? (() => process.env.XAI_API_KEY?.trim() || undefined),
    model: deps.model ?? (() => process.env.XAI_IMAGE_MODEL?.trim() || DEFAULT_IMAGE_MODEL),
    newId: deps.newId ?? (() => crypto.randomUUID()),
  });
}

export const snowGlobes = () => singleton("snowGlobeImages", () => createSnowGlobes());
