# Known issues & limitations (honest list)
1. **Content depth.** 382 prompts and ~33,000 answers: 174 hand-written (hand-tiered from general knowledge) + 208 generated from open datasets with mechanical rank-based tiers (rarity of generated sets is population/generation based, not familiarity), hand-tiered from general knowledge, no frequency data. Valid answers will be missing (0 points, "not found") and some tier placements are debatable. The admin tool and the `unmatched answers` report exist for expanding it. Not a substitute for a real curation pass.
2. **Accounts are username + password only** (no email, no Google). A forgotten password **and** lost recovery code means the account cannot be recovered. Guests who clear browser data without registering lose their identity. Login lockout and rate limits are in memory (reset on restart).
2b. **The app needs a server you host.** The APK/PWA are shells around it; I could not deploy one from here. The Android APK was built and signature-verified but **not run on a device**; no iOS native app (PWA only).
3. **Party state is in memory**; a server restart ends running rooms. No ratings/ranked mode, no load test, bot/AI players not present.
4. **Mobile performance and 60 FPS were not measured** on real devices; the scene uses ~90 animated DOM nodes.
5. **Audio is synthesized and basic**; reference audio unknown.
6. **node:sqlite is experimental** in Node 22 (prints a warning). Pin Node ≥ 22.5.
7. Archive/Daily numbering starts at 2026-12-01 (our own); there is no historical content before launch, so the archive grows daily.
8. Daily question set is derived by a seeded shuffle (max 2 per category); admin can pin a set per date. Questions can repeat across days.
9. The reveal screen shows the canonical form for autocorrected answers, the typed text otherwise.
10. No i18n beyond EN/DE; prompts are authored in both languages by hand.
11. **Offline HTML (`tiefgang.html`)**: single device, no server ⇒ no accounts, friends or Puffer Party; timing and scoring run in the browser (not tamper-proof, fine for personal play). Progress is lost if browser data is cleared unless exported. Opened from `file://`, routes use the URL hash.
12. **file:// storage quirk (fixed with mirrors):** headless Chromium occasionally returned `null` for a localStorage key written moments earlier on `file://` pages (≈1 in 12 reloads in stress tests). The offline build now also mirrors state to sessionStorage and IndexedDB and restores from them (0 losses in 25 stress runs). Clearing all site data still erases progress; use Export.
13. **Wrong-try retries** allow probing an answer set (max 5 tries and 25 s per prompt; server rate limits). Suggestions chips reveal near-miss answers by design.
