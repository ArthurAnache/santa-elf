# Design system: Le Lutin Vocal du Pôle

Direction: a calm winter night, lit by warm golden glows, with slowly falling snow.
The moodboard references (`references/moodboard/`, git-ignored) only set the mood.
No layout, proprietary typeface or logo is taken from them. Seven of them, stated open source by the owner,
are also used as decorative images: see INTEGRATION.md.

## What each reference brought

| # | Reference | Color | Typography | Motion |
|---|---|---|---|---|
| 1 | Starry night, cabin in the snow | Deep night-blue gradient, warm gold window glow → `night` background, `gold` accent | — | Fine, slow snow; still light |
| 2 | Letters on watercolor stripes | Matte berry red on soft green, cream paper | High-contrast serif for titles | None: paper texture carries the material → light grain |
| 3 | Powder sky above a hill | Desaturated powder blue (inspires `snow-400`) | Small bold sans-serif title, left-aligned | Lots of empty space → generous spacing |
| 4 | Star on crumpled red paper | Paper red, fir green as counterpoint | Italic serif + grotesque mix → serif display + UI sans | Small twinkling stars → micro-twinkle |
| 5 | Hat and "ho ho ho" on cream | Burgundy on cream (`cream`, `berry-700`) | Tight display serif + widely tracked capitals → "eyebrow" style | Staggered lines → soft entrance |
| 6 | Dark texture, diffuse glow | Warm brown-black | — | Grain and bokeh → very low-opacity noise layer |
| 7 | Photographed snow globe | Blurred warm gold, off-white | — | Floating flakes, glass reflections → frosted glass cards |
| 8 | Flat-illustrated snow globe | Night blue, fir green, brick red | Plain serif at small size | Round flakes of varied sizes → snow on 3 depth layers |
| 9 | Dark green gradient | Deep fir green → `fir-700` surfaces | — | — |
| 10 | Ornate watercolor card | Softened sage, red and blue | Soft-serif lettering | Fine borders → 1 px translucent rules |
| 11 | Vintage card, lantern | Kraft, green and coral → `cream` as secondary warm tone | Fine script (not used in the UI) | Waving ribbon → supple easing curves |
| 12 | Old postcard | Cream, stamp green | Handwriting + stamp capitals | Dated postmark → source/date tag in tracked capitals and tabular figures |

## Palette

The five required base colors, plus derived shades:

| Role | Token | Value |
|---|---|---|
| Night (background) | `--night-900` | `#0b1d33` |
| Deeper night | `--night-950` | `#06111f` |
| Night surfaces | `--night-800` / `--night-700` | `#13294a` / `#1d3a63` |
| Snow (text) | `--snow-50` | `#f4f8ff` |
| Muted snow | `--snow-200` / `--snow-400` | `#d8e2f0` / `#9fb0c8` |
| Warm gold (accent) | `--gold-500` | `#f5c25b` (`300` `#f9d98f`, `700` `#c9952f`) |
| Berry red | `--berry-500` | `#c0392b` (`400` `#e06a5c`, `700` `#8e2a20`) |
| Fir green | `--fir-500` | `#1f4d3a` (`300` `#7cc4a0`, `700` `#143428`) |
| Paper cream | `--cream` | `#f3ead8` |
| Chart series | `--chart-1` / `--chart-2` | `#c98f22` (readings) / `#5b9be0` (demonstration) |

Text stays `snow-50` or `snow-200` on night. The light shades `berry-400`, `gold-300` and `fir-300` color
badge text, for enough contrast on dark. The two chart colors pass the dataviz validator (lightness band,
chroma, colorblind separation, contrast) on `--night-800`.

## Typography

- **Titles**: elegant serif from system fonts (`Iowan Old Style`, `Palatino`, `Georgia`). No network call.
- **Interface**: clean sans-serif (`system-ui`, `Segoe UI`, `Roboto`, `Helvetica Neue`).
- **Data** (dates, amounts): tabular figures.
- **Scale**: 16 px base, 1.25 ratio → 12 · 14 · 16 · 20 · 25 · 31 · 39 · 49 · 61 px; the two largest are fluid (`clamp`).
- **Eyebrow**: 12 px capitals, 0.16 em tracking.

## Spacing, radii, shadows

- **Spacing**: 4 px grid → 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 · 96.
- **Radii**: 6 (badges) · 12 (buttons) · 20 (cards) · 28 (large button) · pill.
- **Shadows**: long, soft, night-tinted (never pure black), plus a gold glow for the active state.

## Motion

- Durations: 120 ms (hover feedback), 200 ms (transitions), 400 ms (entrances).
- Easing: `cubic-bezier(.22,.61,.36,1)`, a soft ease-out.
- **`prefers-reduced-motion`**: every duration drops to 60 ms, twinkle and movement stop, snow becomes a still
  frame with fewer flakes (or `mode: "off"` disables it), the sled and chart appear in place.

## Files

- `src/ui/tokens.css`: **single source** of tokens. The snow canvas reads its color from these variables.
- `src/ui/base.css`: reset, typography, grain, reduced motion.
- `src/ui/components.css` + `components.tsx`: button, frosted glass card, confidence badge, source tag, snow layer.
- `src/ui/snow.ts`: snow canvas. `src/ui/snow-context.tsx`: one layer per page, shared mode.
- `src/ui/screens.css`: screen layouts.
- `src/app/ecrans/*`: the screens, driven by `src/mocks/` only. `/ecrans/design-system` shows every token.
