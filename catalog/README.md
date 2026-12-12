# Catalog (part C): prices, price history, carts

No dependencies. Node 20+.

```bash
node catalog/server.mjs                 # http://127.0.0.1:5175, demo partner feed
UPSTREAM_CATALOGUE=http://localhost:5175 node server.mjs   # bench on 5173 relays to the catalog
```

The bench (port 5173) relays `/api/prices*`, `/api/carts*` and `/api/catalog*` to this service. It also checks
the UI-only nonce before it relays `/validate`.

## Sources (authorized channels only, no scraping)

| Mode | When | `source` | `source_nom` |
|---|---|---|---|
| eBay Browse API, marketplace EBAY_US | `EBAY_CLIENT_ID` and `EBAY_CLIENT_SECRET` are set | `api_officielle` | `eBay Browse API (EBAY_US)` |
| Demo partner feed | otherwise, or if eBay fails | `flux_partenaire` | `Demo partner feed (DummyJSON)` |

`produit_id` has the source as a prefix: `ebay:v1|123|0`, `demo:42`. Every price has `source`, `source_nom`
and `date_releve_iso` (when we read it from the source).

### Add the eBay keys
1. On developer.ebay.com, create a Production keyset (App ID = client id, Cert ID = client secret).
2. Put them in the 1Password Environment used by `./run.sh` as `EBAY_CLIENT_ID` and `EBAY_CLIENT_SECRET`.
   Do not create a `.env` file. Do not commit them.
3. Start the catalog with the secrets injected: `op run --environment "$(cat .envid)" -- node catalog/server.mjs`.
   The start line says `mode=ebay`. `GET /api/catalog/health` shows `"ebay_configured": true`.

The service gets a client-credentials token (scope `https://api.ebay.com/oauth/api_scope`) and caches it
until 60 s before it expires. It never logs the keys or the token.
Optional env: `EBAY_ENV=sandbox`, `EBAY_DELIVERY_ZIP` (US zip for delivery estimates),
`EBAY_DEFAULT_DELAI_JOURS` (default 7, used when eBay gives no delivery date), `CATALOG_PORT`, `CATALOG_HOST`,
`CATALOG_DATA_DIR`, `DEMO_TRANSIT_DAYS` (default 3).

## Endpoints

### `GET /api/catalog/search?q=&max_price_usd=&deadline_iso=&limit=`
For the voice tool `comparer_prix`. `q` is required. `limit` is 1-10, default 5.
```json
{ "query": "perfume", "query_used": "perfume", "title": "Calvin Klein CK One", "mode": "demo", "count": 2,
  "quotes": [ { "produit_id": "demo:6", "title": "...", "image": "https://...", "url": null,
    "vendeur": "Calvin Klein", "prix_usd": 49.99, "frais_livraison_usd": 0, "total_usd": 49.99,
    "delai_jours": 10, "date_arrivee_estimee": "...", "date_releve_iso": "...",
    "source": "flux_partenaire", "source_nom": "Demo partner feed (DummyJSON)",
    "over_budget": false, "too_late": false,
    "delai_estimation": "feed says \"Ships in 1 week\" + 3 days transit (our estimate)",
    "frais_livraison_connus": false } ] }
```
`query_used` is the query that gave the results (see "fewer words" below).
Ranking:
- With `max_price_usd`: only items with `total_usd` <= budget. If none fits, the cheapest items, with `over_budget: true`.
- Items that arrive by `deadline_iso` (end of that day) come before late ones (`too_late: true`); then relevance; then cheapest.
- Demo feed: every word must match. If nothing matches, the search tries again with one word fewer at a time.
  It drops likely modifiers first (numbers, colors, materials, sizes, adjective endings) and always keeps at least
  one likely noun. eBay: at most 4 extra calls.

### `GET /api/prices?produit_id=&recipient_id=&prix_base=[&max_price_usd=&deadline_iso=]` → `PriceQuote[]`
- `produit_id` = `ebay:…` or `demo:…`: one fresh quote for that item.
- Any other id (the UI sends `p-<gift-slug>`): search by the words of the slug, up to 3 quotes. The quotes keep
  the requested `produit_id` (so history and cart match), and `item_id` gives the real source id.
Quotes have the same extra fields as search items.

### `GET /api/prices/history?produit_id=` → `PricePoint[]`
Only the checks we made, from `catalog/data/price-log.jsonl`. Every quote returned by search or prices is logged.
A quote with the same product, seller and check date (cached feed) is logged once. Nothing is invented.

### `POST /api/carts` → `Cart`
Body: `{ recipient_id, produit_id, vendeur?, total_usd?, delai_jours?, budget_max_usd?, deadline_iso? }`.
The total comes from our last check (less than 24 h old) for that product and seller. Only if there is no check,
it uses `total_usd` from the body and `source_nom` says "price sent by the client (not checked)".
`statut` is `en_attente_validation`. Extra fields: `vendeur`, `source`, `source_nom`, `date_releve_iso`,
`over_budget`, `too_late`. Carts are kept in `catalog/data/carts.json`. Also `GET /api/carts/:id`.

### `POST /api/carts/:id/validate` `{ "nonce": "..." }`
The bench gives the nonce only to the UI (`/api/ui/carts/:id/nonce`, header `x-lutin-origine: interface`) and
checks it before it relays, and forwards `x-lutin-origine`. This service also requires
`x-lutin-origine: interface` and a nonce, and listens on 127.0.0.1 only. No payment is made.
The voice agent must never call it.

### `GET /api/catalog/health`
`{ mode, ebay_configured, price_log_points }` (no secret values).

## Limits
- The demo feed has about 190 generic products (no tea, no chess set, for example). A search with no match returns `count: 0`.
- Demo feed: no shipping cost (`frais_livraison_usd: 0`, `frais_livraison_connus: false`); the arrival is the feed's
  dispatch time plus our transit estimate.
- Deadline and budget come from the query or the body: this service cannot read recipients (part B). The UI sends
  `max_price_usd`/`deadline_iso` on `/api/prices` and `budget_max_usd`/`deadline_iso` on `POST /api/carts`.
