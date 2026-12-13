# Catalogue sources

Rule: a source enters the catalogue only through an **official API** or a **partner product feed**.
A site with neither is excluded. We never scrape a merchant site.

Before the demo, each owner of a key must read the current terms: the notes below are what to check,
not a legal review.

| Source | Channel | `source` | Status | Access | Terms to check |
|---|---|---|---|---|---|
| eBay (EBAY_FR) | Browse API | `api_officielle` | Adapter done, approval pending | Free developer account, OAuth client credentials | eBay API License Agreement: data freshness, display of eBay content, link back to the item |
| Awin merchants (ex. Fnac, Darty, Rakuten FR, if their programme accepts us) | Product feed (CSV) | `flux_partenaire` | Adapter done | Publisher account + accepted programme per merchant | Awin publisher terms + each programme's terms (deep links, price display) |
| Amazon.fr | Product Advertising API / Creators API | `api_officielle` | Not done | Needs an Associates account with qualifying sales | Check that a new account can call the API before the demo |
| Cdiscount, Leroy Merlin, Decathlon… | Through an affiliate network feed only | `flux_partenaire` | Not done | Via Awin / Effinity / Kwanko if the programme accepts us | Same as Awin |
| Demonstration | Local fixed data (about 20 gift ideas, French and English keywords) | `flux_partenaire` | Done | None (`CATALOG_DEMO=1`) | Shown as "Démonstration (données fictives)" everywhere |
| Demonstration feed | Public DummyJSON test feed (`dummyjson.com/products`, ~190 English products), fetched as a feed, cached 1 h | `flux_partenaire` | Done | None (`CATALOG_DEMO=1`, same switch) | Shown as "Démonstration (données fictives) · flux DummyJSON". Prices are fictional, read as EUR. Delay from `shippingInformation` (business days, worst case; unreadable = offer skipped). The feed publishes no shipping cost: this fictional source uses its own fictional flat fee of 4.99 € (never shown as free). Offline insurance: if the live feed fails or takes more than 3 s, the committed copy `adapters/demoFeed.snapshot.json` is used, shown as "… (copie hors ligne)" with the snapshot date as reading date; the live feed is retried after 5 min |
| Demonstration stand-in | None: a fictional item named after the gift idea, made only when no source has it (`adapters/demoIdea.ts`) | `flux_partenaire` | Done | None (`CATALOG_DEMO=1`, same switch) | Shown as "Démonstration (données fictives) · article créé pour l'idée", with a 🎁 illustration and no merchant link. Price invented within 8 % of the elf's estimate for the idea (`estime_eur`), else from the budget (70 to 90 % of it, shipping included), else between 24 and 60 €; two fictional shops (3 and 7 business days). With real sources on, it comes only after their broadened and over-budget searches found nothing |

## Rules every adapter follows

- Returns `PriceQuote` from `contracts.ts`, with `date_releve_iso` = time the data was read
  (feed download time for a feed, not request time).
- Sets `url_offre` to the link the source gives for the offer (eBay `itemWebUrl`, Awin `aw_deep_link`),
  through `offerUrl()` (http/https only). No link from the source means no `url_offre`: never build one.
- Skips an offer with no published delivery delay: we cannot promise Christmas without it.
- Converts amounts with `src/lib/money.ts` (exact cents).
- Records every reading in the price store, so history and fallback work.
- `search()` returns only products whose title matches **every** search word (`matchesAll` in
  `src/catalog/query.ts`). A word also matches its French/English translation (`SYNONYM_GROUPS`: montre/watch,
  bougie/candle…), so a query in either language reaches every source. `searchProducts` then retries with fewer words when nothing matches, and returns
  the cheapest products marked `hors_budget` when nothing fits the budget.

## Real prices today: which sources need no multi-day approval? (research, 2026-12-12)

Desk research only: nobody signed up for anything. Some developer portals did not load (Kroger, walmart.io,
Etsy terms, Best Buy legal page). The points marked "not verified" come from secondary sources and must be
checked on the official page before use. eBay Browse API approval is pending (1+ business day).

| Source | Channel, region | Sign-up delay | Keys | Price / shipping / delivery fields | Terms on displaying prices | Today? |
|---|---|---|---|---|---|---|
| **Best Buy Products API** | Official API, US | Key by email activation, minutes. **Free email domains (Gmail, Yahoo…) are refused**: a company-domain email is needed | `apiKey` query parameter | `salePrice`, `regularPrice`, `shippingCost`, shipping levels, `onlineAvailability`, image, `url`. **No arrival date** | ToS: no caching "except on a temporary basis"; links expire after 7 days; some MAP prices hidden. Our reading log is a grey area (not verified) | **Yes**, with a company email |
| **Kroger Products API** | Official API, US | Self-serve app registration, appears instant (not verified on the official portal) | OAuth2 client credentials, scope `product.compact` | Regular and promo price **per store** (`locationId` required); fulfillment flags; stock; images. **No shipping cost, no ETA** | API terms not verified; about 10k calls/day (secondary source) | **Likely**, but grocery and household goods, few gifts |
| eBay Browse API | Official API, US/EU | Developer account approval pending (1+ business day) | OAuth client credentials | Price, shipping cost, `min/maxEstimatedDeliveryDate` (with `X-EBAY-C-ENDUSERCTX`) | eBay API License Agreement: freshness, link back to the item | After approval (adapter done) |
| Etsy Open API v3 | Official API, US/EU | New apps reviewed, days (not verified) | `x-api-key` (+ OAuth for private data) | Price, images, URL; shipping profiles partly; no reliable ETA | Data must not be more than 6 h staler than etsy.com (archived terms); mandatory "Etsy is a trademark…" notice | Maybe, not today |
| Walmart Affiliate API (walmart.io) | Official API, US | walmart.io app + Impact affiliate account (reviewed) | Consumer ID + RSA-SHA256 signed headers | `salePrice`, shipping, stock, images, URL (not verified) | Not verified | No (approval) |
| Awin | Partner feeds, EU (+US) | Publisher account reviewed, then each advertiser approves separately: days | Feed key (`AWIN_FEED_URL`) | Price, `delivery_cost`, `delivery_time`, stock, image, deep link | Per advertiser programme | No (days); adapter done |
| CJ product search | Official API (GraphQL), US/EU | Publisher account; search returns 403 until advertisers accept you | Personal access token | Price, image, link, sometimes shipping | Per advertiser | No |
| Rakuten Advertising | Official API, US | Publisher account + per-merchant approval (not verified) | OAuth client ID/secret | Price, image, link | Not verified | No |
| Amazon Creators API (replaces PA-API 5) | Official API, US/EU | Approved Associates account **and 10 qualifying sales in the last 30 days** | OAuth2 credential | Price, availability, images, URL | 24 h cache max; timestamp + "accurate as of" disclaimer; **"must not have price tracking and/or price alerting functionality"**: conflicts with our history and alerts | **No** |
| Target | No public API; catalog via Impact | Impact approval | Impact SID + token | Via Impact catalog | Not verified | No |
| Google Content / Merchant API | Merchant-side only, not a search API (Content API sunset 2026-08-18) | n/a | n/a | n/a | n/a | No |
| bol.com Catalog API | Official affiliate API, NL/BE | bol partner account (process not verified) | Client credentials (not verified) | Price, delivery info, images, URL | Not verified | Maybe (EU) |
| Sovrn Commerce price API | Official API, US/EU | Free account, Commerce API access needs approval | `secret <key>` header | Price comparison across merchants | Not verified | No |
| SerpApi, Apify actors, SearchAPI… | **Third-party scraping: not authorized** | n/a | n/a | n/a | n/a | **Never** |

What this means for us:
- **Best Buy** is the only gift-friendly source with real prices and real shipping cost reachable today, if a team
  member has a company-domain email. It gives no delivery date: by our rule (no published delay, no promise),
  an adapter would need its shipping levels mapped to a published delay, or the offers are skipped.
- **Kroger** is probably instant, but its range is grocery and household goods, prices are per store, and it
  gives no shipping cost: its offers would be skipped by our "unknown shipping is not free" rule unless we
  quote store pickup only.
- None of these APIs returns a real arrival date except eBay. Arrival dates stay computed by `delivery.ts`
  from a published delay.
- Amazon is excluded: eligibility (10 sales) and its ban on price tracking.
- Price history: Best Buy allows only temporary caching and Amazon forbids tracking. Before adding a source,
  check that its terms allow our append-only reading log (`store.ts`); if not, the history for that source
  must be turned off.

Sources: bestbuyapis.github.io/api-documentation, developer.kroger.com, developer.ebay.com,
developer.etsy.com/documentation, walmart.io/apidocs/affiliates/quickstart, developer.awin.com,
developers.cj.com, affiliate-program.amazon.com/help/operating/policies, partners.target.com/faqs,
developers.google.com/shopping-content/guides/sunset, api.bol.com/marketing/docs/catalog-api,
viglink-developer-center.readme.io.

## Product images

One rule (`src/catalog/image.ts`): an image is shown only when the source publishes an https URL; anything
else is dropped. Fictional demo items show an emoji `illustration` instead, never a photo.

- eBay Browse API: `image.imageUrl` is eBay-hosted. The eBay API License Agreement lets an app display eBay
  content it received, with the item shown as an eBay listing and a link back to it; images must not be
  altered or kept beyond the data-freshness rules. Not verified on the current official page today.
- Awin feed: `merchant_image_url` (or `aw_image_url`) is published for display by publishers; each
  advertiser's programme terms may restrict use (ex. no editing, link to the product). Not verified.
- DummyJSON (demo): public test images, fictional products. The offline snapshot keeps the thumbnail URL.

## Seller location (map)

- An offer may carry `lieu_vendeur` (`LieuVendeur`, `src/geo/types.ts`), only when its source publishes
  where the item ships from. Not in `contracts.ts` yet (`SourcedQuote` in `adapters/types.ts`).
- eBay: `itemLocation` of getItem (city, postalCode, country; postal codes are often partial, ex. `690**`).
  Located with `src/geo/geocode.ts` (OpenStreetMap Nominatim, cached, 1 request/s, 2.5 s budget per offer);
  on failure the place stays without a point, never guessed.
- Awin: the standard feed has no "ships from" column: no `lieu_vendeur`.
- Demo sources: publish none, so the map shows an empty state for them.
- Nominatim usage policy (https://operations.osmfoundation.org/policies/nominatim/): max 1 request/s for the
  whole app, an identifying User-Agent, results cached, no autocomplete, the endpoint switchable with
  `GEOCODER_URL`, and the UI shows "© OpenStreetMap contributors".
