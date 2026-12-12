# Recommendation engine

Independent Grok-backed gift recommendations for one recipient. The module does not search the web, does not buy anything, and does not own the shared recipient contracts. Field names stay those of the team contract: `prenom`, `budget_max_eur`, `cadeau`, `prix_estime_eur`, and the rest.

Prices are estimates. `a_verifier` always states that they were not checked with a merchant.

## Integrate

Import it from the backend only. The API key is read from the server environment and is never returned to the browser.

```ts
import {
  recommend,
  recommendEvents,
  formatSse,
  RecommendationError,
} from "./recommendation/index.ts";

app.get("/recommendations/:id/stream", async (req, res) => {
  const recipient = await loadRecipient(req.params.id);
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  try {
    for await (const event of recommendEvents(recipient)) {
      res.write(formatSse(event));
    }
  } catch (error) {
    // `erreur` was already written for a RecommendationError.
    if (!(error instanceof RecommendationError)) {
      res.write(formatSse({ type: "erreur", message: "La recommandation a échoué." }));
    }
  } finally {
    res.end();
  }
});
```

`recommend(recipient)` returns the final `Recommendation`. `recommendEvents` yields:

- `progress` — cache, generation, validation, verification, or retry
- `explication` — one short `raison` per gift
- `resultat` — the three gifts
- `erreur` — then the generator throws `RecommendationError`

Progress text is meant for the shopper. Model reasoning is discarded.

Pass `cache: null` to skip the in-memory profile cache, or `createMemoryCache()` for a store you control. The default cache lasts for the process.

There are no runtime dependencies. Node 22 or newer runs the TypeScript directly. Import paths include `.ts` for that reason.

## Configuration

| Variable | Role |
| --- | --- |
| `XAI_API_KEY` | Server-side key for `https://api.x.ai/v1/responses`. Required unless mock mode is explicit. |
| `GROK_MODEL` | Model id. Defaults to `grok-4.7`, the id in the [Grok models guide](https://docs.grok.com/developers/models). |
| `RECOMMENDATION_MOCK` | Set to `true` or `1` to force mock mode. |
| `RECOMMENDATION_TIMEOUT_MS` | Overall deadline in milliseconds. Defaults to 90000. |
| `RECOMMENDATION_REQUEST_TIMEOUT_MS` | Per-call timeout in milliseconds. Defaults to 30000. |

`options.model` overrides `GROK_MODEL`. `options.timeoutMs` and `options.requestTimeoutMs` override the timeout variables. `options.mock: false` forces a real call even if the mock variable is set. A failed API call is never replaced by mock data.

Requests use `reasoning.effort: "low"`. The whole run aborts after 90 seconds, and each HTTP call aborts after 30 seconds, or sooner when less time remains. One retry is allowed when time is left. No search or shopping tool is sent.

## 1Password

Keep the key in 1Password and inject it when the backend starts. Do not commit a dotenv file and do not expose the variable to client code.

```bash
printf '%s\n' 'XAI_API_KEY=op://Private/Grok/api-key' 'GROK_MODEL=grok-4.7' > /tmp/santa-elf.env
op run --env-file=/tmp/santa-elf.env -- npm start
```

## Mock and demo

From this directory:

```bash
npm test
npm run demo -- --mock
```

The demo prints SSE frames for Camille, a sample recipient with a 45 € budget, interests, exclusions and gifts already given. Omit `--mock` when `XAI_API_KEY` is present to call Grok.

## What the checks enforce

The generation call must return JSON for exactly three gifts and the right `recipient_id`. The module then rejects a negative price, an exact duplicate, a price above a usable budget, or wording that presents a price as verified.

The verification pass rejects gifts that are only semantically the same as an exclusion or a gift already given (écharpe / foulard, écouteurs / casque, thé / thés). A second Grok call reviews the three gifts again. Local failures are not cleared by the model.

If the budget is missing, not a finite number, or not positive, it is reported in `informations_manquantes` and no replacement amount is introduced. Confidence drops to `faible` when interests or the budget are missing.
