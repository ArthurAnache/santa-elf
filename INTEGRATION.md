# Integration notes (member D)

## Image assets

### Source and rights

The 12 moodboard images were provided by the project owner (member D) on 2026-12-12, who stated that all of
them are **open source**. No licence name or source URL was given. Before a public release, record each
image's licence and origin in the table below; if one cannot be confirmed, replace it.

Images showing a brand mark, a stamp or a person's name are excluded, whatever their licence (see below).
No logo or event branding (1Password, Grok, OpenAI, the hackathon) is used in the interface.

### Originals

Originals are **not in Git**. They live in `references/moodboard/` (git-ignored, 1.6 MB in total) on the
owner's machine, named `01-…` to `12-…`. They are small, so Git LFS is not needed: share them on the team
drive if another member needs them. Only the optimised derivatives below are committed.

### Assets in `src/assets/images/` (WebP, quality 78, 148 KB in total)

| File | From original | Size | Used in | Treatment |
|---|---|---|---|---|
| `hero-night-cabin.webp` | 01 night cabin | 508×936 | Home: hero panel behind the elf | Native size; night fade at the bottom |
| `reco-card-holiday-tree.webp` | 10 holiday tree card | 480×695 | Recommendations: card 1 header | Resized; cover-cropped to 140 px high |
| `reco-card-ho-stripes.webp` | 02 watercolour stripes | 480×667 | Recommendations: card 2 header | Resized; cover-cropped |
| `reco-card-santa-hat.webp` | 05 Santa hat | 480×762 | Recommendations: card 3 header | Resized; cover-cropped |
| `map-snowy-hill.webp` | 03 snowy hill | 476×290 | Map: header of the steps panel | Cropped to the hill and parcels |
| `snowglobe-frame-photo.webp` | 07 snow globe photo | 502×540 | Snow globe: frame shown during the poetic loading | Cropped to the globe; CSS flakes on top |
| `price-header-bokeh.webp` | 07 snow globe photo (top) | 502×96 | Prices: header strip of the history card | Cropped to the bokeh band |

All of them are decorative: `alt=""`. They load through `next/image` (static import, responsive `sizes`).
None is animated; the CSS around them (globe glow, falling flakes) stops under `prefers-reduced-motion`.
Layout was checked at 1440, 768 and 390 px: no image covers text or the "Valider" button, and there is
no horizontal scroll.

### Left out

| Original | Reason |
|---|---|
| 04 star on red paper | Shows an "Air1" watermark (a brand mark). Usable only after the rights to that mark are confirmed. |
| 12 1908-style postcard | Shows a postage stamp with a portrait, a postmark and a person's name. |
| 06 bokeh strip | 148×66 px: too small for any slot; the same effect is done in CSS. |
| 09 green strip | 136×38 px: a plain gradient, reproduced with the `--fir-*` tokens. |
| 08 flat snow globe | No slot left: the globe frame uses the photo (07), which reads better on the night background. |
| 11 vintage greetings card | No slot left among the five requested; kept as a colour and type reference only. |
