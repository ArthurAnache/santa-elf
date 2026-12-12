# Lutin Vocal du Pôle: plan for parts A (voice) and C (catalog) — decided 2026-12-12

Non-negotiable rules (from the team plan)
- Catalog only through authorized channels: official APIs and partner feeds. NO scraping of merchant sites.
- No automatic purchase; the agent never enters a card. Validation ONLY via the UI "Valider" button (server enforces: header x-lutin-origine: interface + one-time nonce from /api/ui/carts/:id/nonce).
- The elf says at the start that it is an AI.
- Every price shows its source and its check date.
- Secrets ONLY from env vars injected by `op run` (./run.sh). Never print, log, hardcode or commit them. Never create .env files.

Decisions
- Market USD / US. Contract fields renamed *_eur -> *_usd (see contracts.ts). Other names stay French.
- Demo language: English (the elf speaks English).
- A = Grok Voice realtime API (model grok-voice-latest), wss://api.x.ai/v1/realtime, ephemeral token from
  POST https://api.x.ai/v1/realtime/client_secrets {"expires_after":{"seconds":300}} with XAI_API_KEY.
  Browser auth: new WebSocket(url, [`xai-client-secret.${token}`]). Docs: https://docs.x.ai/developers/model-capabilities/audio/speech-to-speech.md
  and https://docs.x.ai/developers/rest-api-reference/inference/voice.md (append .md to read docs as markdown).
- C = eBay Browse API (EBAY_US marketplace, OAuth client-credentials) + a demo partner feed fallback (DummyJSON,
  labelled "Demo partner feed"). Price history = our own log of checks (price, source, date) persisted on disk.
  eBay keys (EBAY_CLIENT_ID, EBAY_CLIENT_SECRET) are not available yet: code must work without them (fallback).
- Priority: both working in a simple form, then polish.

Layout (local repo; will be moved into the team's shared repo later)
- server.mjs + public/ : integration bench (member D's mock UI + mocked endpoints). Relays to UPSTREAM_VOIX / UPSTREAM_CATALOGUE when set.
- voice/   : part A (owner: voice agent)
- catalog/ : part C (owner: catalog agent)
- contracts.ts : shared types. Change only with the coordinator's OK.
Run the bench: ./run.sh (op run with the 1Password Environment in .envid) or `node server.mjs` for mock mode. Port 5173.
