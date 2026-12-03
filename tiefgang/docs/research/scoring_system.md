# Scoring system

## Tiers (CONFIRMED live: tier ladder shown on the reveal screen)
| Tier | Points | Depth |
|---|---|---|
| PLANKTON | 10 | 100 m |
| TOO CLEVER | 15 | 150 m |
| SCHOOLER | 30 | 300 m |
| RARE | 60 | 600 m |
| DEEP CUT | 85 | 850 m |
| ONE IN A KRILLION | 100 | 1,000 m |
Invalid / unknown answer: 0 points (INFERRED); timeout: 0 (ASSUMED). Max dive = 700 points = 7,000 m (trench floor). Depth = score × 10 (CONFIRMED "+10 PTS · sink 100m").

Observed tier colors (CONFIRMED from the page's CSS variables): plankton `#8fa3c4`, too clever `#ff9f43`, schooler `#4de3ff`, rare `#ff5252`, deep cut `#9d7bff`, krillion `#ffd166`, miss `#3d4f6e`.

## How rarity is decided in the reference (CONFIRMED via FAQ)
- Mechanical where possible: a familiarity database of how often a word/name appears in what people read and write.
- Otherwise "a combination of LLM assistance and a manual pass".
- The top-tier answer ("the Krillion") is not purely the rarest: it is also chosen for "fun factor" and must be something at least a few players actually find.
- "TOO CLEVER" = the go-to "obscure" pick that is not actually obscure.

## Our methodology (ASSUMED)
- Each question stores a **hand-curated answer set in six ordered tier groups** (`data/questions-*.ts`). Validity is decided first, rarity second (tier is a property of the canonical answer, never of the player's spelling).
- Per question configurable; no universal frequency formula. AI may suggest answers but nothing is scored unless a human put it in the data (the admin tool edits the same data).
- The data set (100 prompts) is a **demonstration dataset**, hand-assigned from general knowledge without frequency data; tier placement is a judgement call and expected to be corrected through the admin dashboard and the "unmatched answers" report. This is stated in `known_issues.md`.
- Points never come from the client; the API ignores any `score`/`points` fields (covered by `tests/api.test.ts`).

## Generated question sets (mechanical rarity)
`scripts/gen-data.mjs` builds `data/generated.ts` (208 questions) from open data: world-countries, i18n-iso-countries (EN/DE names), GeoNames cities (all-the-cities), Pokémon names (EN/DE), Unicode CLDR languages/currencies (EN/DE). Tiers follow stated rank rules: countries/capitals by the population of their GeoNames cities (top 22 plankton → smallest territories krillion), cities by population rank (global or within the country), languages by a hand-listed world-language list → official-somewhere → rest, currencies major/in-use/historic, Pokémon by icon/generation. A dive contains at most one generated question; packs and Unlimited use all.
