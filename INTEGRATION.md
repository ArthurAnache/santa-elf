# Integration notes (member D)

## Image assets

### Source and rights

The 12 moodboard images were provided by the project owner (member D), who confirmed on 2026-12-12 that they
are **the owner's own creations** (status (a)). None is licensed from a third party (b) or kept as a reference only (c).

Even so, two are not placed in the interface, because they carry marks the interface must not show:
a watermark of a brand (04) and an official-looking postage stamp with a portrait, a postmark and a person's
name (12). No logo or event branding (1Password, Grok, OpenAI, the hackathon) is used anywhere.

### Originals

Originals are **not in Git**. They live in `references/moodboard/` (git-ignored, 1.6 MB in total) on the
owner's machine, named `01-…` to `12-…`. They are small, so Git LFS is not needed: share them on the team
drive if another member needs them. Only the optimised derivatives below are committed.

### Tokens

Every image is declared once in `src/ui/images.css` and used through these variables:

| Token | File | Used by |
|---|---|---|
| `--bg-home` | `hero-night-cabin.webp` | Home scene (the photo itself loads through `next/image`) |
| `--bg-home-blur` | `home-night-cabin-blur.webp` (80 px, pre-blurred) | Home scene fill, conversation transcript backdrop |
| `--texture-map` | `map-texture-snowy-hill.webp` | Map base layer, under a night wash |
| `--texture-chart` (+ `--texture-chart-opacity: 0.12`) | `chart-texture-bokeh.webp` | Behind the price chart |
| `--texture-globe` | `snowglobe-frame-photo.webp` | Snow globe glass (loaded through `next/image`) |
| `--accent-cart` | `cart-accent-santa-hat.webp` | 40 px accent next to the cart total |
| `--overlay-night` | (gradient) | Dark overlay that keeps text readable on the home scene |

Large images (home photo, recommendation visuals, snow globe photo) go through `next/image`: responsive
`srcset`, lazy loading below the fold, and `priority` preload for the home photo.

### Assets in `src/assets/images/` (WebP, quality 70-78, 140 KB in total)

| File | Original | Size | Screens | How it is used |
|---|---|---|---|---|
| `hero-night-cabin.webp` | 01 night cabin | 508×936 | Home | Full-height photo on the right, fading into its blurred copy; night gradient on the left for the text |
| `home-night-cabin-blur.webp` | 01 night cabin | 80×148 | Home, conversation | Stretched blur filling the home screen; blurred backdrop of the transcript panel |
| `reco-astronomie.webp` | 01 night cabin (sky) | 480×360 | Recommendations | Framed 4:3 visual for the "astronomie" category |
| `reco-art.webp` | 02 watercolour stripes | 480×360 | Recommendations | Framed 4:3 visual for "art" |
| `reco-jeux.webp` | 10 holiday tree card | 480×360 | Recommendations | Framed 4:3 visual for "jeux" |
| `reco-default.webp` | 05 Santa hat | 480×360 | Recommendations | Framed 4:3 visual for any other category |
| `map-texture-snowy-hill.webp` | 03 snowy hill | 530×297 | Map | Base layer of the map, route drawn on top |
| `snowglobe-frame-photo.webp` | 07 snow globe photo | 502×540 | Snow globe | Glass backdrop during the loading phrases |
| `chart-texture-bokeh.webp` | 07 snow globe photo (top, blurred) | 502×220 | Prices | Texture behind the chart at 12 % opacity |
| `cart-accent-santa-hat.webp` | 05 Santa hat | 160×160 | Cart | Round 40 px accent next to the total |

All are decorative: `alt=""`, or CSS backgrounds.

### Not placed in the interface

| Original | Reason | Mood recreated with |
|---|---|---|
| 04 star on red paper | Shows an "Air1" watermark, a brand mark. Usable after the rights to that mark are confirmed, or with the mark cropped out. | Berry and gold tokens |
| 12 1908-style postcard | Postage stamp with a portrait, a postmark and a person's name. | Cream token, serif type |
| 06 bokeh strip | 148×66 px, too small for any slot. | Gold glows (`--glow-gold`), globe halo, chart texture from 07 |
| 09 green strip | 136×38 px, a plain gradient. | `--fir-*` tokens (Validate button gradient) |
| 08 flat snow globe | No slot left: the globe photo (07) reads better on the night background. | The SVG globe of the snow globe screen |
| 11 vintage greetings card | No slot left among the requested ones. | Serif titles, cream and berry tokens |

### Contrast on images

Measured on screenshots with the text hidden, taking the lightest 2 % of background pixels under each text
box (WCAG ratio, 4.5:1 for body text, 3:1 for large text):

| Screen | Width | Lowest text contrast |
|---|---|---|
| Home | 1440 px | 10.9:1 (eyebrow), body text 13.6:1 |
| Home | 390 px | 11.0:1 |
| Map labels | 1440 px | 7.3:1 (labels also have a night outline) |
| Price chart | 1440 px | axis labels 5.9:1, legend text 7.0:1 |

## Interface language

The `/ecrans` screens are in English, by the owner's decision (2026-12-12). This differs from CLAUDE.md
("Language": user-facing text in French), which the team has not changed yet. Still in French on these screens,
because the text comes from member C's catalogue code: the demo source name (`DEMO_SOURCE_NOM`), the demo
history label (`libelle_demonstration`) and the compromise reason (`raison_compromis`). Prices keep the
French euro format of `formatEur` (`src/lib/money.ts`). The voice persona and `VoiceElf.tsx` (member A) stay French.
