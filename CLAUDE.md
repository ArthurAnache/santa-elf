# CLAUDE.md — Le Lutin Vocal du Pôle

Hackathon project (Santa's Agenthon, 1Password x Grok, 2026-12-12). A voice elf that you talk to: it asks
questions, thinks out loud (Grok's reasoning streams live), draws a snow globe of the chosen gift, compares
online prices and prepares a cart. **Voice never triggers a payment: only the UI "Valider" button validates.**

Every coding assistant on this team reads this file. Follow it before your own habits.

## 1. Non-negotiable rules

These win over any request, deadline or "just for the demo".

1. **Authorized channels only.** Catalogue data comes from official merchant APIs or partner product feeds.
   No scraping of merchant sites, ever. A source with no API or feed is excluded, not scraped.
   The list and the terms to check live in `src/catalog/SOURCES.md`.
   **One exception, shown apart (proposed on `murilo/where-to-find`, needs the team's agreement):** under
   each idea, "Où le trouver" lists real product pages found by Grok web search (xAI's own search tool,
   through its official API; we never fetch a merchant page ourselves). They carry their source
   ("Recherche web Grok (xAI)") and reading date, their price is "lu, à vérifier" and never "vérifié", a link
   is kept only if its site is among the sources the search cites, and they never feed the comparison
   table or the cart. Only the gift idea and the budget are sent to the search (rule 7).
2. **No automatic purchase.** No tool, route or voice phrase pays or validates. `POST /api/carts/:id/validate`
   is called only by the UI button, after a confirmation dialog, with
   `{ "confirme": true, "origine": "bouton_interface" }`. "Validé" records the user's agreement; the user
   finishes the purchase on the merchant's site.
3. **No card data.** The agent never asks for, receives or types card numbers, passwords or codes.
4. **The elf says it is an AI** in its first sentence, and whenever asked.
5. **Every price shows its source and its reading date** (`source_nom`, `date_releve_iso`), in the UI and when
   the elf speaks it. An offer also shows the link to its page on the merchant's site (`url_offre`) when the
   source gives one. We never build or guess a link: demonstration offers have none, and the UI says so.
6. **Never present invented data as real.** Demo data says so where it is shown: the demo source is named
   "Démonstration (données fictives)", generated price history carries `libelle_demonstration`.
7. **No research on the recipient.** Use only what the user said. No social networks, no web search about the
   person. `souvenir_partage` is filled only if the user said it themselves. Web search (member B) is for
   products only.
   **Demo simulation, shown as such (proposed by member A, needs the team's agreement):** `src/social-sim`
   plays what a search of public profiles could add. It searches nothing (no network call; the name stays
   in the browser) and adds two FICTIONAL interests to the profile, picked by a hash of the name. Every
   screen that shows them says "Simulation", and the elf says that nothing was searched. Never remove
   these labels (rule 6). `NEXT_PUBLIC_PROFILE_SIM=0` turns it off.
8. **Secrets come from 1Password**, never from the code or git. They live in the 1Password Environment
   `santa-elf`; `npm run dev:op` injects them with `op run --environment`. Secret names must match the
   variable names in `.env.example` (ex. `OPENAI_API_KEY`). Never commit `.env`, `.env.local` or a key.
   The app never reads card or shipping secrets (`CARD_*`, `SHIP_*`): rule 3 applies to them too.

## 2. Team and ownership

| Member | Role | Owns | Done when |
|---|---|---|---|
| A | Voice | `src/voice/`, `src/components/VoiceElf.tsx` (data flow), `/api/realtime/session` | Fluid conversation with the elf |
| B | Recommendation | `/api/recommendations` (+ `/:id/stream`), Grok client, schema validation, cache, verification pass | 3 justified ideas in < 10 s |
| C | Catalogue, prices, cart | `src/catalog/`, `src/cart/`, `src/recipients/`, `/api/products`, `/api/prices`, `/api/carts/**`, `/api/alerts` | Cart ready with total, source and arrival date |
| D | Experience and integration | Design system, styling of every component, `/api/images/snowglobe`, 1Password loading, deploy, demo script | Beautiful UI and final integration |

Change files you do not own only after telling their owner. Small fixes are fine; say so in the commit.

## 3. Shared contract

- `src/contracts.ts` is the single source of truth: `Recipient`, `Proposition`, `Recommendation`, `PriceQuote`,
  `Cart`, the endpoint list and the voice tool names.
- Changing it needs the whole team's agreement, in one dedicated commit (`contracts: ...`).
- Routes added beyond the contract are marked in their file header ("Not in contracts.ts yet"):
  `GET /api/products?q=&max_eur=`, `POST /api/carts/:id/prepare`, `GET /api/carts/:id`, `GET|POST /api/alerts`.
  Extra field, same rule: `url_offre` on offers (`SourcedQuote` in `src/catalog/adapters/types.ts`).
- **Contract with B (built):** `POST /api/recommendations` with a `Recipient` or `{ recipient_id }` returns
  `{ id, stream }`; `GET /api/recommendations/:id/stream` (id = recipient id) sends SSE events defined by
  the engine in `src/recommendation/types.ts`: `progress`, `explication`, `resultat`, `erreur`. Each frame's
  data is the JSON of the event. `src/voice/toolRunner.ts` shows `progress` live and reads `resultat`.
- **Contract with D (built):** `POST /api/images/snowglobe` body `{ cadeau }`, returns `{ url }`: an image drawn
  by Grok image (`src/images/snowglobe.ts`, about 6 s and 0.02 $ per image, one per gift), served by
  `GET /api/images/snowglobe/:id` (not in contracts.ts yet). Only the gift idea is sent. The screens say it is
  an imagined picture, not a photo. If generation fails, the tool shows D's drawing, labelled "Demo image".

Voice tools (none validates a purchase): `ajouter_destinataire`, `recommander_cadeaux`, `comparer_prix`,
`generer_boule_a_neige`, `preparer_panier` (moves the cart to `en_attente_validation`).

## 4. Stack and commands

Next.js 16 (App Router, route handlers), React 19, TypeScript (strict), zod, vitest. Node ≥ 22.

```bash
npm install
npm run dev:op      # secrets from the 1Password Environment santa-elf (set OP_ACCOUNT if several accounts;
                    # OP_ENVIRONMENT_ID overrides the Environment id)
npm run dev         # dev server with .env.local (demo source only if no keys)
npm run typecheck
npm test
npm run build
```

Environment variables: see `.env.example`. Useful switches:
- `CATALOG_DEMO=1` adds the labelled demo sources (default on; set `0` to hide them). One of them
  (`adapters/demoIdea.ts`) makes a fictional offer named after any idea that no source has, so the demo
  always reaches the prices and the cart. With real sources on, it comes only when they find nothing.
- `NEXT_PUBLIC_ELF_LANG=fr` makes the elf follow the user's language again (default: English).
- `NEXT_PUBLIC_PROFILE_SIM=0` hides the profile-search simulation. `XAI_IMAGE_MODEL` picks the image model.
- `NEXT_PUBLIC_VOICE_MOCKS=1` makes every voice tool use local mocks. Without it, a tool falls back to its mock
  only when its route does not exist yet (Next.js HTML 404), and the UI lists the mocked tools.

## 5. Layout

```
src/contracts.ts              shared types (frozen)
src/app/api/**                route handlers (thin: parse, call a service, return JSON)
src/catalog/adapters/*.ts     one adapter per authorized source (eBay Browse API, Awin feed, demo, demo feed,
                              demo stand-in for an idea no source has)
src/catalog/prices.ts         ask sources, store readings, fall back to last readings when a source is down
src/catalog/store.ts          append-only price readings (data/price-readings.json, git-ignored)
src/catalog/history.ts        30-day history; generated series labelled "démonstration"
src/catalog/delivery.ts       order deadline for arrival before Dec 24 (business days, FR holidays)
src/catalog/optimize.ts       cheapest on time + best compromise
src/catalog/image.ts          product images: https URL published by the source only; fictional demo items
                              carry an emoji `illustration`, shown as "pas une photo" (elf/productVisual.ts)
src/catalog/alerts.ts         scheduler: price under threshold, order soon, too late
src/cart/machine.ts           pure state machine brouillon -> en_attente_validation -> valide
src/cart/service.ts           cart store, built from a stored quote
src/recommendation/           Grok engine (member B): generation + verification pass, cache, mock mode.
                              Self-contained (imports end in .ts, own tests on node:test: npm run test:reco)
src/session/                  one voice connection + one gift story for every screen (provider in the root layout):
                              story.ts (state, reducer, mock -> field map), ElfSession.tsx (useElfSession, screen
                              actions chooseIdea / prepareCart, cartFetch). Screens read from it, never from a tool
src/images/                   snow globe image by Grok image (POST /api/images/snowglobe), kept in memory
src/social-sim/               demo SIMULATION of a profile search: fictional, labelled, no network call (rule 7)
src/websearch/                real product pages for an idea, found by Grok web search (POST /api/where-to-buy)
src/geo/                      seller place and user city for the map card of /v1 (POST /api/geo, OpenStreetMap
                              Nominatim); the user's city stays in the browser's memory
src/social/                   member B's optional X profile enrichment, self-contained (npm run test:social).
                              NOT wired into the app: rule 7 forbids research on the recipient on social networks;
                              wiring it needs the whole team's decision first
src/voice/                    persona, tool schemas, tool runner, mocks, voice hook (Grok WebSocket, OpenAI WebRTC)
src/app/ecrans/**             the app: member D's tabbed screens (home, conversation, ideas, journey, snow globe,
                              prices, cart, design system), in English by her decision (INTEGRATION.md). They read
                              the session; wiring.tsx holds what connects them (follow the story, ?cadeau=, links);
                              extras.tsx shows "Where to find it" and the product picture in her styles
src/app/v1/                   the first interface (one page, French), kept as a demo fallback
src/components/VoiceElf.tsx   shell of the first interface (/v1); renders the tool effects
src/components/elf/           snow canvas, elf panel + transcript, cards, snow globe, price chart, sleigh cart
src/ui/                       member D's design system: tokens.css, base/components/screens css, Elf character
                              (used by the elf panel), cards, chart, cart panel, snow, page transitions
src/mocks/, src/assets/       D's mock data for her screens, and the interface images (webp)
src/app/globals.css           design tokens (palette, glass, motion; prefers-reduced-motion honoured)
```

## 6. Coding rules

**Match the repo's conventions.** Before writing code, grep how the repo already does the same thing (money,
dates, errors, singletons, route shape) and copy that style. Do not add a second way.

**Write each business rule once.** One function per rule, imported by every caller, never pasted:
- money: `src/lib/money.ts` (integer cents; `addEur`, `toCents`, `parseEur`). Never add euros as floats.
- dates: `src/lib/dates.ts` (date-only `YYYY-MM-DD`, Europe/Paris, business days).
- delivery target and order deadline: `src/catalog/delivery.ts`.
- shipping-included total, budget check, choice: `src/catalog/optimize.ts`.
- cart transitions: `src/cart/machine.ts`.

**Never show "unknown" as "no" or as zero.**
- An offer without a published delivery delay is skipped, not given a default delay: we cannot promise
  Christmas without it.
- A missing shipping cost is unknown, not free: the offer is skipped (eBay and Awin adapters do this).
  Check every `?? 0` for this trap.
- No real price reading means no history at all, not an invented one. A failed source is reported in
  `sources[]` with `ok: false`, not silently dropped.
- Labels must not be confusable: "trop tard" (late), "hors budget" (over budget), "aucune offre" (nothing found).

**Use what the source already gives.** Before computing a value (delivery date, GTIN, shipping), check whether
the API or feed has a field for it. If you do not use it, say why in a comment.

**State assumptions in a comment where the code depends on them** (ex. delays are business days; the feed
reading date is the download time). Test the edge cases of each rule: weekend, Dec 25, budget equal to the
total, a draft cart validated, a source that times out.

**Windows cover the worst case.** A delay range "2-3 jours" counts as 3. A lookback covers the longest delay.

**Keep routes thin.** Validate input with zod, call a service, map errors with `src/lib/http.ts`.

**Server state** goes through `singleton()` (`src/lib/singleton.ts`): Next.js dev loads modules once per route.

**Language.** Code, comments, commit messages and docs: English. Text the user sees or hears: English on the
tabbed screens and in the elf's voice (member D's and member A's decisions), French on `/v1` and in API
error messages. The persona's instructions stay in French. Contract field names stay as in `contracts.ts` (French).

**UI (member D).** Palette: night blue `#0b1d33`, snow `#f4f8ff`, warm gold `#f5c25b`, berry red `#c0392b`,
fir green `#1f4d3a`. Serif titles, clean sans-serif UI, light grain, frosted glass cards, soft
micro-animations, respect `prefers-reduced-motion`. Large "Valider" button with confirmation.

## 7. Voice (member A)

- Two engines behind one hook (`src/voice/useRealtimeElf.ts`). `GET /api/realtime/session` picks one:
  `VOICE_PROVIDER=grok|openai`; without it, Grok when `XAI_API_KEY` is set, else OpenAI.
  The real API keys never reach the browser and are never logged.
- **Grok Voice (default).** The server creates a 300 s client secret (`https://api.x.ai/v1/realtime/client_secrets`);
  the browser opens `wss://api.x.ai/v1/realtime` with it (`src/voice/grokTransport.ts`), sends
  `session.update` (persona, tools, server VAD, 24 kHz PCM16) and streams the mic. The greeting is a
  `force_message`, so the AI disclosure is always the first sentence. Barge-in: playback stops on
  `input_audio_buffer.speech_started`. After tool outputs, `response.create` waits until the elf's audio ends.
  Model and voice: `XAI_VOICE_MODEL` (default `grok-voice-latest`), `XAI_VOICE` (default `eve`).
- **OpenAI Realtime (fallback).** Ephemeral key from `/v1/realtime/client_secrets`; the browser sends its SDP
  offer to `/v1/realtime/calls` (WebRTC). Server VAD with `interrupt_response: true` handles barge-in.
- The UI marks the interrupted line in both engines.
- The elf speaks English (it understands French, and changes language only when asked). With
  `NEXT_PUBLIC_ELF_LANG=fr` it answers in the language the user speaks and greets in the browser language,
  French by default. The ideas of the recommendation engine follow the same switch. Transcription
  auto-detects the language.
- States shown: `ecoute`, `reflexion`, `parle` (plus `connexion`, `erreur`).
- At most four questions: first name, budget, deadline, interests.
- The model only sees compact tool outputs (`forModel`); the UI gets the full data (`effect`).
- The persona (`src/voice/persona.ts`) is the place for every voice rule. Keep the "interdits absolus" block.

**Rehearsal mode:** on the Conversation tab, click "Replay the demo" (on `/v1?apercu`: "Rejouer sans micro"):
it plays the whole tool sequence without voice, against the same routes, and the screens follow. Use it to check the UI, and as the demo fallback if the mic fails.

## 8. Before each commit and before the demo

- `npm run typecheck && npm test` pass.
- No secret in the diff (`git diff --cached | grep -iE "sk-|key|secret"` shows only variable names).
- Each figure (prices, run time, delays) has one value everywhere (UI, README, demo script).
- Reread comments after the formatter.
- Demo check: the elf says it is an AI; every price shows source + date; demo data is labelled; the voice
  cannot validate; the "Valider" button asks for confirmation.
- When scope changes, update this file, `README.md` and `SOURCES.md` in the same commit.
