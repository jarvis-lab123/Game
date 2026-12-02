# Game state machine (per game, server-held)
```
start ─► idle ──arm──► asking ──answer / deadline+1.5s──► revealed ──next──► idle (idx+1) …
                                                             └─ last prompt answered ─► done (status=complete)
```
- `asking` has two sub-phases derived on the client: **intro** (`now < startsAt`, 3 s) and **clock** (`startsAt ≤ now < deadline`, 25 s).
- Expiry: the client submits whatever is typed; the server accepts until `deadline + 1.5 s`, afterwards records a 0-point timeout. If nobody answers, any later request settles the prompt as a timeout.
- Recovery: `GET /api/game/:id` returns the phase and absolute times, so a reload resumes the clock where it really is.
- Pack completion writes `pack_progress` (best score kept); daily completion feeds streaks.
