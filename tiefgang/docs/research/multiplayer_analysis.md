# Puffer Party

## CONFIRMED (FAQ + lobby page)
- Hot-potato category game inspired by JKLM BombParty. Hidden random fuse **10–30 s** (default settings), shared by the whole room; passing hands the **remaining** time to the next player; **under 8 s → reset to 8 s**; new random fuse after each pop. Server lag can make the puffer look still active on a client.
- Lobby: name entry, rating ladder (KRILL … LEVIATHAN by streak), modes 1V1 / 3S / 4–6 / 8–10, RATED vs QUICK PLAY, HOST A ROOM (public or private), JOIN BY CODE, PUBLIC ROOMS list.
- "Last one floating wins."

## UNKNOWN
How a pass is validated (assumed: a valid answer in a category), lives per player, scoring/rating formula, reconnect rules, what "3S" means.

## Tiefgang implementation (ASSUMED parts marked)
`server/party.ts` (Socket.IO, in-memory rooms). Server owns: room state, player list, holder, fuse deadline, pass and pop events. **The deadline is never sent to clients** (hidden fuse; no timer manipulation).
- Create public/private room (4-char code), join by code or public list, host starts with ≥ 2 players, up to 10.
- Holder must give a valid, not-yet-used answer for the round's prompt (any tier counts) → puffer passes to next alive player with `max(remaining, 8 s)` (CONFIRMED rule); otherwise it pops: holder loses 1 of **2 lives** (ASSUMED), new prompt + fresh random fuse; last alive wins; host can rematch.
- Disconnect: if the holder drops the puffer is passed on immediately; others get a 30 s grace to reconnect (socket re-attach by player token), then are eliminated.
- Tested: fuse/pass maths in `tests/unit.test.ts`; two real browser contexts create/join/start in `tests/e2e/e2e.mjs`. Not load-tested.
