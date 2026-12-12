# Catalogue sources

Rule: a source enters the catalogue only through an **official API** or a **partner product feed**.
A site with neither is excluded. We never scrape a merchant site.

Before the demo, each owner of a key must read the current terms: the notes below are what to check,
not a legal review.

| Source | Channel | `source` | Status | Access | Terms to check |
|---|---|---|---|---|---|
| eBay (EBAY_FR) | Browse API | `api_officielle` | Adapter done | Free developer account, OAuth client credentials | eBay API License Agreement: data freshness, display of eBay content, link back to the item |
| Awin merchants (ex. Fnac, Darty, Rakuten FR, if their programme accepts us) | Product feed (CSV) | `flux_partenaire` | Adapter done | Publisher account + accepted programme per merchant | Awin publisher terms + each programme's terms (deep links, price display) |
| Amazon.fr | Product Advertising API / Creators API | `api_officielle` | Not done | Needs an Associates account with qualifying sales | Check that a new account can call the API before the demo |
| Cdiscount, Leroy Merlin, Decathlon… | Through an affiliate network feed only | `flux_partenaire` | Not done | Via Awin / Effinity / Kwanko if the programme accepts us | Same as Awin |
| Demonstration | Local fixed data | `flux_partenaire` | Done | None (`CATALOG_DEMO=1`) | Shown as "Démonstration (données fictives)" everywhere |

## Rules every adapter follows

- Returns `PriceQuote` from `contracts.ts`, with `date_releve_iso` = time the data was read
  (feed download time for a feed, not request time).
- Skips an offer with no published delivery delay: we cannot promise Christmas without it.
- Converts amounts with `src/lib/money.ts` (exact cents).
- Records every reading in the price store, so history and fallback work.
