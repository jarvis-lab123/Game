# Page inventory (reference vs. Tiefgang)

| Screen | Reference URL | Observed (CONFIRMED unless noted) | Tiefgang |
|---|---|---|---|
| Home / Daily dive | `/` | Title with RGB-split glitch, subtitle, "7 prompts · 25 seconds…", HOW TO PLAY, Privacy link, PUFFER PARTY card (BETA badge), ▼ BEGIN DESCENT ▼, "DIVE #140", ARCHIVE / THEMED PACKS / UNLIMITED ∞, hamburger, sound, settings, merch icons | `/` Home.tsx |
| Prompt screen | `/` (in-page) | HUD: DEPTH (left), 7-segment progress, SCORE (right); "PROMPT 1 OF 7", prompt, "▼ rarer answers sink deeper ▼", "descending · the clock starts in 3", then 25 s countdown, text input "type one answer…" (maxlength 256, autocomplete off) | `/play/:id` Play.tsx |
| Reveal | in-page | Tier name, quoted answer, "+10 PTS · sink 100m", tier blurb, tier ladder, DESCEND ▼, depth ruler with "YOU" marker | Play.tsx |
| Results | in-page | not captured end-to-end (INFERRED: summary + share) | Results in Play.tsx |
| Unlimited | `/unlimited/classic` | "THE ENDLESS DIVE", "ENDLESS DIVE #1", "OPEN THE DIVE LOG ∞"; paywall copy appears under Archive | `/unlimited` |
| Archive | `/archive` | Paywall: "THE OCEAN CONTINUES · UNLOCK UNLIMITED · $5" | `/archive` (free) |
| Themed packs | `/packs` | Words & Language (30 chapters), At the Movies (30), Sports (30), Geography (30), Music = coming soon; "FREE FOR NOW · BETA · ANSWERS & SCORING MAY HAVE ISSUES"; Logbook/Restore | `/packs`, `/packs/:id` |
| Puffer Party | `/party` | Name entry, buddy ladder (KRILL … LEVIATHAN), modes 1V1 / 3S / 4–6 / 8–10, RATED vs QUICK PLAY, HOST A ROOM, PUBLIC·LISTED, JOIN BY CODE, PUBLIC ROOMS list | `/party` |
| My Krillion | `/account` | Google sign-in, streak stats ("midnight ET", archive replays do not extend streaks), completed dives per mode, earned dive buddies by streak (5/14/30/45/60/75/100/150 days) | `/account` |
| Friends | `/friends` | Sign in with Google to add friends; compare daily scores and answers | `/friends` (code based) |
| FAQ | `/faq` | 15 questions (answer curation, rarity, autocorrect, puffer timer, purchases) | `/faq` |
| Privacy | `/privacy` | random browser-generated player id, localStorage, answers sent to server, Mediavine ads | `/privacy` |
| Admin | – | not public | `/admin` (token) |

UNKNOWN: modal contents of Settings (button exists), "Dive log" screen, the results screen, archive list layout (paywalled), pack chapter gameplay.
