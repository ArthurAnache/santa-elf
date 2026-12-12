# Design system — Lutin Vocal du Pôle

Direction : une nuit d'hiver calme, éclairée par des lueurs dorées, avec de la neige qui tombe lentement.
Les références du moodboard (`references/moodboard/`, hors Git) donnent seulement l'ambiance.
Aucune mise en page, illustration, typographie propriétaire ou logo n'en est repris.

## Ce que j'ai retenu de chaque référence

| # | Référence | Couleur | Typographie | Mouvement |
|---|---|---|---|---|
| 1 | Nuit étoilée, chalet dans la neige | Dégradé bleu nuit profond, lueur or chaud des fenêtres → fond `night` et accent `gold` | — | Neige fine et lente, lumière qui ne bouge pas |
| 2 | Lettres sur rayures aquarelle | Rouge baie mat sur vert doux, papier crème | Serif à fort contraste pour les titres | Aucun : la texture papier porte la matière → grain léger |
| 3 | Ciel poudré au-dessus d'une colline | Bleu poudré désaturé (inspire `snow-400`) | Petit titre sans-serif gras, ferré à gauche | Beaucoup de vide → espacements généreux |
| 4 | Étoile sur papier rouge froissé | Rouge papier, vert sapin en contrepoint | Mélange serif italique + grotesque → serif display + sans d'interface | Petites étoiles qui scintillent → micro-scintillement |
| 5 | Bonnet et « ho ho ho » sur crème | Bordeaux sur crème (`cream`, `berry-700`) | Serif display serré + sous-titre en capitales très espacées → style « eyebrow » | Décalage léger des lignes → entrée en douceur |
| 6 | Texture sombre et brillance diffuse | Brun-noir chaud | — | Grain et bokeh → couche de bruit à très faible opacité |
| 7 | Boule à neige photographiée | Or chaud flou, blanc cassé | — | Flocons en suspension, reflets du verre → cartes en verre dépoli |
| 8 | Boule à neige en aplats | Bleu nuit, vert sapin, rouge brique | Serif sobre en petit corps | Flocons ronds de tailles variées → neige en 3 plans de profondeur |
| 9 | Dégradé vert sombre | Vert sapin profond → surfaces `fir-700` | — | — |
| 10 | Carte ornée aquarelle | Sauge, rouge et bleu adoucis | Serif à empattements doux | Bordures fines → filets de 1 px translucides |
| 11 | Carte vintage, lanterne | Kraft, vert et corail → `cream` comme ton chaud secondaire | Script fin (non retenu pour l'interface) | Ruban qui ondule → courbes d'animation souples |
| 12 | Carte postale ancienne | Crème, vert timbre | Écriture manuscrite + capitales de tampon | Tampon daté → étiquette source / date en capitales espacées et chiffres tabulaires |

## Palette

Couleurs de base imposées, complétées de nuances dérivées :

| Rôle | Token | Valeur |
|---|---|---|
| Nuit (fond) | `--night-900` | `#0b1d33` |
| Nuit plus profonde | `--night-950` | `#06111f` |
| Nuit surface | `--night-800` / `--night-700` | `#13294a` / `#1d3a63` |
| Neige (texte) | `--snow-50` | `#f4f8ff` |
| Neige atténuée | `--snow-200` / `--snow-400` | `#d8e2f0` / `#9fb0c8` |
| Or chaud (accent) | `--gold-500` | `#f5c25b` (`300` `#f9d98f`, `700` `#c9952f`) |
| Rouge baie | `--berry-500` | `#c0392b` (`400` `#e06a5c`, `700` `#8e2a20`) |
| Vert sapin | `--fir-500` | `#1f4d3a` (`300` `#7cc4a0`, `700` `#143428`) |
| Crème papier | `--cream` | `#f3ead8` |

Le texte reste en `snow-50` ou `snow-200` sur le fond nuit. Les nuances claires `berry-400`, `gold-300` et `fir-300` servent au texte des badges, pour un contraste suffisant sur fond sombre.

## Typographie

- **Titres** : serif élégant, chargé depuis les polices du système (`Iowan Old Style`, `Palatino`, `Georgia`). Aucun appel réseau.
- **Interface** : sans-serif net (`system-ui`, `Segoe UI`, `Roboto`, `Helvetica Neue`).
- **Données** (dates, valeurs) : chiffres tabulaires.
- **Échelle** : base 16 px, rapport 1,25 → 12 · 14 · 16 · 20 · 25 · 31 · 39 · 49 · 61 px. Les deux plus grands niveaux sont fluides (`clamp`).
- **Eyebrow** : capitales de 12 px, espacement 0,16 em, inspiré des sous-titres en capitales espacées.

## Espacements, rayons, ombres

- **Espacements** : grille de 4 px → 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 · 96.
- **Rayons** : 6 (badges) · 12 (boutons) · 20 (cartes) · 28 (grand bouton) · pilule.
- **Ombres** : ombres longues et douces, teintées nuit (jamais du noir pur), plus un halo or pour l'état actif.

## Mouvement

- Durées : 120 ms (retour au survol), 200 ms (transitions), 400 ms (entrées).
- Courbe : `cubic-bezier(.22,.61,.36,1)`, un ralenti doux.
- **`prefers-reduced-motion`** : toutes les durées passent à 60 ms, le scintillement et les déplacements sont coupés, et la neige devient une image fixe de quelques flocons (ou se désactive avec `mode: "off"`).

## Fichiers

- `src/ui/tokens.css` — **source unique** des tokens. Le canvas de neige lit ses couleurs depuis ces variables CSS.
- `src/ui/base.css` — reset, typographie, grain, mouvement réduit.
- `src/ui/components.css` — bouton, carte en verre dépoli, badge de confiance, étiquette de source.
- `src/ui/snow.js` — couche de neige en canvas.
- `src/ui/demo.html` — page de démonstration (`python3 -m http.server`, puis ouvrir `/src/ui/demo.html`).
