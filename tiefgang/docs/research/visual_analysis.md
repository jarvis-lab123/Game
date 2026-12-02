# Visual analysis & design system

## Observed (CONFIRMED)
- Fonts: **VT323** body; heavy letter-spaced pixel display type for buttons/labels. Body text `rgb(232,241,255)`, primary button fill `rgb(16,29,51)`.
- Surface scene: pale-blue sky, pixel clouds, pixel sun, boat with red flag on the waterline; below the line the water darkens; a vertical depth ruler on the right edge with "YOU" marker; silhouette fish; landmark captions at depths ("sperm whales hunt below here", "the Titanic rests here — 3,800m").
- HUD: DEPTH (top-left) and SCORE (top-right) in notched dark panels, 7 progress squares top-center, hamburger and sound buttons.
- Primary CTA: wide dark panel, thick cyan border, glow.
- Scanline overlay, chromatic-aberration (cyan/pink) title.
- Depth zones named on screen: sunlight fades, midnight zone, abyssal zone, hadal zone.

## Tiefgang design system (`web/src/styles.css`, CSS variables)
`--ocean-surface/-shallow/-mid/-deep/-abyss`, `--panel`, `--line`, `--accent` (cyan), `--accent-2` (pink-red), `--gold`, `--text`, `--text-dim`, `--t-*` tier colors, `--font-body: VT323`, `--font-pixel: Press Start 2P`, spacing `--sp-1…5`, `--dur-fast/-dur/-dur-slow`, `--ease`. Colorblind palette via `[data-cb='1']`. Reduced motion via `[data-motion='reduced']`.

## Art
All sprites are original character-grid pixel art rendered as SVG rects (`web/src/sprites.tsx`): krill diver, boat, fish, jellyfish, anglerfish, squid, crab, kelp, puffer. Backgrounds are CSS gradients keyed to depth (surface → 200 m → 1,000 m → 3,000 m → 6,000 m → 7,000 m). No reference assets are used.

## Not verified
Exact pixel dimensions/spacing of the reference, character sprite frames, parallax behaviour on scroll (UNKNOWN; screenshots only). See `../testing/comparison_report.md`.
