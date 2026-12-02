# Original game overview (reference: krillion.io)

Method: real Chromium via Playwright at 430×932, public pages and the public endpoints the page itself calls. No authentication was bypassed, no private API touched, no source code copied. Screenshots are in `screens/`.
Legend: **CONFIRMED** observed directly · **INFERRED** strongly suggested · **ASSUMED** our decision · **UNKNOWN** not established.

## What it is
- CONFIRMED: A one-person pixel-art underwater trivia game ("the daily dive"). Next.js site, font VT323, dark navy pixel panels with cyan borders, CRT scanlines, red krill diver beneath a boat, pixel clouds and sun at the surface.
- CONFIRMED: **7 prompts · 25 seconds each · rarer answers sink deeper.** One answer per prompt, six rarity tiers, each point sinks the diver 10 m.
- CONFIRMED modes/routes (sitemap + nav): Daily dive `/`, Unlimited `/unlimited/classic`, Puffer Party `/party`, Archive `/archive`, Themed packs `/packs`, My Krillion `/account`, Friends `/friends`, FAQ `/faq`, Privacy `/privacy`, plus external merch store and a sister game.
- CONFIRMED: monetisation in the reference: "Unlock Unlimited · $5", unlocks remove ads (Mediavine), Google sign-in to carry purchases between devices.
- CONFIRMED: creator states it is a one-person project and that copycat clones exist and confuse search results.

## Decision for this project (ASSUMED, deliberate)
- Name **Tiefgang** (German for "draught/depth") instead of "Krillion", own pixel art, own questions and answer sets, own sounds. Nothing from the reference's curated content was copied. This respects the creator's explicit concern about clones that pass as the original.
- **Everything free:** Unlimited, all packs, archive. No ads, no payment code. (User requirement: "unlimited dives, kein Geld".)
- **Bilingual EN/DE:** UI, prompts and accepted answers in both languages (user requirement).
