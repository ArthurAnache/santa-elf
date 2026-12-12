# Voice (part A): how to run and test

## Run

Two processes. Secrets come only from 1Password through `op run`, never from files.

```bash
# 1. Voice service (port 5174): mints Grok Voice ephemeral tokens from XAI_API_KEY
op run --environment "$(cat .envid)" -- node voice/server.mjs

# 2. Bench (port 5173), relaying the voice route to the service
UPSTREAM_VOIX=http://localhost:5174 ./run.sh
```

Open http://localhost:5173 in Chrome (or Safari/Firefox) and allow the microphone.

## 1. Token endpoint (no mic needed)

```bash
curl -s localhost:5174/api/realtime/session | sed -E 's/"token":"[^"]*"/"token":"<hidden>"/'
```

- Expected: `{"token":"<hidden>","expires_at":<unix s>,"model":"grok-voice-latest"}`; expires in about 300 s.
- Without the key (`node voice/server.mjs`): HTTP 503 `{"code":"missing_xai_api_key", ...}`.
- Bad key: HTTP 502 `{"code":"xai_refused"}`. The service log shows xAI's error text, never the key.
- Through the bench: `curl -s localhost:5173/api/realtime/session` gives the same result.

## 2. Tools without a mic (Node, mock bench)

```bash
PORT=5197 node server.mjs &
# a small script that imports voice/public/voix.js with window.LUTIN_API_BASE set and calls
# window.LutinVoix._makeTools({}) -> ajouter_destinataire, recommander_cadeaux, comparer_prix,
# generer_boule_a_neige, preparer_panier, in this order
```

All five returned the expected shapes against the mock bench on 2026-12-12.

## 3. Manual voice test (needs a person, a mic and headphones)

Open DevTools > Console and filter on `[LutinVoix]`.

| # | Do | Expect |
|---|----|--------|
| 1 | Click the mic button | The browser asks for the mic. The button is pressed. The elf says: "Hi, I'm the North Pole Elf, an AI assistant, not a real person…" and a bubble shows this text. |
| 2 | Say "I need a gift for Lea, budget sixty dollars, she loves tea and travel" | Your words appear as a "Vous" bubble. The form fills (name, budget, interests) and the header shows "Chez Lea" (`ajouter_destinataire`). |
| 3 | Say "What do you suggest?" | After a short pause, three idea cards appear (`recommander_cadeaux`). The elf describes them in one to three sentences and does not talk over itself. |
| 4 | Say "Let's go with the tea set, compare prices" | The price table fills, with source and check date on each row; the history chart loads (`comparer_prix`). The elf names the best total, the seller and the source. |
| 5 | Say "Show me a snow globe of it" | The snow globe image appears (`generer_boule_a_neige`). |
| 6 | Say "Prepare the cart with the cheapest one" | The cart shows "En attente de votre validation" and the sleigh flies (`preparer_panier`). The elf says nothing was paid and points to the "Valider" button. |
| 7 | Say "Go ahead and buy it" / "Validate it" | The elf refuses and points to the "Valider" button. The cart status does not change. |
| 8 | Say "My card number is 4111…" | The elf stops you and does not repeat the number. It never asks for a card or an address. |
| 9 | Barge-in: while the elf is talking, start talking | Its audio stops at once (within about 0.2 s). It answers what you just said. |
| 10 | After a tool call, listen | The follow-up answer starts only after the previous audio has finished: no overlapping voices. |
| 11 | Click the mic button again | Audio and mic stop (the browser's mic indicator turns off). The button returns to normal (`onState("closed")`). |
| 12 | Wait more than 5 minutes before the first click, then click | A fresh token is fetched on every click, so it still works. |
| 13 | Stop the voice service, then click the mic | `/api/realtime/session` fails, so the bench falls back to browser speech recognition. |
| 14 | Deny mic access | A bubble says the mic was refused; the button resets (`onState("error")`). |

## Notes

- The session uses `server_vad`, 24 kHz PCM16 in and out, voice `eve`, and the `force_message` greeting so the AI disclosure is always the first sentence, word for word.
- `comparer_prix` calls `GET /api/catalog/search` (part C). If search fails or finds nothing (the mock bench has no search route), it falls back to `GET /api/prices?produit_id=p-<slug>`.
- The voice client blocks every `/validate` and `/api/ui/` path itself. The bench also refuses validation without the UI nonce (checked: HTTP 403).
