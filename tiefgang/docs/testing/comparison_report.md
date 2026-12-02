# Comparison with the reference (visual + functional)
Side-by-side screenshots: reference `docs/research/screens/*-430.png`, ours `docs/testing/screens/*`.

| Aspect | Reference | Tiefgang | Match |
|---|---|---|---|
| Layout of home (title, subtitle, modes, CTA, 3 buttons) | as listed in page_inventory | same order and structure | close |
| Palette | navy panels, cyan borders, tier colors from CSS vars | same tier hexes; panel/cyan approximated by eye | close |
| Typeface | VT323 + pixel display | VT323 + Press Start 2P | close |
| Surface scene | sky, sun, clouds, boat+flag, krill, depth ruler with YOU | all present, own pixel art | close, art differs by design |
| Prompt/reveal flow | intro 3 s → 25 s → reveal → DESCEND | identical sequence | match |
| Reveal contents | tier, answer, +PTS · sink, blurb, ladder | same | match |
| Points/depth | 10/15/30/60/85/100, 10 m per point | same | match |
| Timer expiry | auto-submits typed text | same | match |
| Autocorrect | very generous (2-letter match) | stricter by design | **intentionally different** |
| Content | curated large answer sets | 100 demo prompts, hand-tiered | **far smaller** |
| Packs | 4 × 30 chapters | 7 packs × 3–5 chapters | smaller |
| Unlimited/Archive/Packs | paid | free | intentionally different |
| Puffer Party | unknown beyond FAQ | rules from FAQ implemented | partial |
| Sign-in | Google | transfer code | intentionally different |
| Sound | unknown | synthesized | unknown |
Not verified pixel-for-pixel; no automated image diff was built (original assets are not in the repo).
