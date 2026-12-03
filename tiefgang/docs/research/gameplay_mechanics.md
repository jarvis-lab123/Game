# Gameplay mechanics

## Flow (CONFIRMED)
1. ▼ BEGIN DESCENT ▼ → prompt 1 of 7 appears immediately with a **3-second "descending · the clock starts in 3/2/1"** intro.
2. 25-second countdown; text input is focused; Enter submits.
3. On expiry the **typed text is auto-submitted** (probe: typed "Ni", waited, server answered for "Ni"; screenshot `daily-timeout.png`).
4. Reveal: tier name, answer, `+N PTS · sink N×10 m`, one-line tier blurb, DESCEND ▼ for the next prompt.
5. After prompt 7 the dive ends (results).

## Public API shape the reference uses (CONFIRMED by observing normal gameplay; Disallowed for crawlers by robots.txt, so it was only observed through the page, never scraped)
- `GET /api/today` → `{date, dayNumber, resetsAt, prompts:[{id,text}×7]}`; the 7 prompts are the same for everyone and change daily.
- `POST /api/submit` with `{date, promptId, answer, previewCorrection, playerId, runId}` → `{accepted, answer(canonical), tier, score, receipt}` where the receipt is a signed token (INFERRED: server-signed proof of score).
- `previewCorrection:true` is sent while typing (INFERRED: autocorrect preview line).
- Scoring is server-side; the client only displays.

## Wrong tries (ours, ASSUMED)
An answer that is not found counts as **wrong** and the same prompt stays open: red “FALSCH” feedback, the text stays selected, the clock keeps running, up to **5 wrong tries** per prompt (the 5th, or any wrong answer at expiry, is recorded as NOT FOUND = 0). Server: `POST /api/game/:id/answer` returns `miss: {raw, left}` without recording; local build identical.

## Autocorrect (ours, visible)
While typing, the preview shows the **autocorrect line** (“Brazzil” → *Brazil*, tap or Enter applies it and the field is replaced) or **did-you-mean chips** for bigger slips / half-typed words (`suggestAnswers`, never tiers or points); Tab accepts. The reveal states “Autokorrektur: raw → name”. Tolerance (silent matching) and autocorrect (visible correction) are separate: see below.

## Autocorrect v2 (ours)
Pipeline in `shared/match.ts`: exact → alias → umlaut/diacritic fold → spacing/hyphen-insensitive → word order → plural/suffix → **sound-alike skeleton** (EN+DE spelling habits: ph/f, ck/k, sch/s, v/w, c/k …, only if it points to ONE answer) → **Damerau-Levenshtein typo matching** (swapped neighbours cost 1) with a length-scaled budget (≤3 letters exact, 4–7: 1 slip, 8–11: 2, 12+: 3; bigger slips must keep the first letter) → refuse when two different answers are equally close. The typed-text preview line shows the matched name without revealing points. Covered by `tests/unit.test.ts` (autocorrect v2).

## Answer validation (CONFIRMED via FAQ)
- Answer sets are aggregated from datasets (dictionaries, wikis, encyclopedias), merged and cleaned; aliases are checked.
- Autocorrect is generous, even across alias spellings (FAQ example: "sea monkey" → "Threebanded Sheephead" via alias "sea donkey").
- Probe: the reference corrected the 2-letter input "Ni" to "NIS". **Our matcher is deliberately stricter** (no typo matching for answers under 5 letters, no guess when two answers are equally close) – ASSUMED, documented in `shared/match.ts`.
- "Why was my answer not listed?" → creator says missed sources cause this.

## Our implementation (ASSUMED where it differs)
- Hierarchy: exact normalized → alias → spelling variant (umlaut/ß/diacritics folding, simple plural) → controlled typo → reject.
- Timer is **server authoritative**: the server stores `q_starts_at` and `q_deadline`; the browser derives the display from the server clock offset. Submissions up to 1.5 s after the deadline are tolerated (latency), later ones become timeouts. Unanswered prompts are settled lazily as 0-point timeouts.
- One daily attempt per player per ET day; reload resumes (INFERRED same in the reference; UNKNOWN exact rule).
- Duplicate submission for one prompt → HTTP 409 with the existing result.
