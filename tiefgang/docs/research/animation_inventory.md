# Animation inventory

| Animation | Reference | Tiefgang |
|---|---|---|
| Title glitch | CONFIRMED (RGB split) | `glitch` keyframes, 6 s loop |
| Boat bobbing | CONFIRMED (static capture shows slight shifts; INFERRED) | `boatBob` |
| Begin button pulse | CONFIRMED (Playwright reported the element as "not stable") | `beat` glow |
| Diver descent (camera) | CONFIRMED depth/ruler move after reveal | camera `translate3d`, 0.9–1.8 s ease |
| Bubbles / fish drift | CONFIRMED bubbles + silhouettes | `rise`, `swim` |
| Tier reveal pop | CONFIRMED tier text appears with glitch | `pop-in`, krillion `shimmer` |
| Score/depth counters | INFERRED | `useCountUp` (cubic ease-out) |
| Puffer wobble / explosion | UNKNOWN for reference | `wobble`, `boom` |
All loops honour **Reduce motion** (setting + `prefers-reduced-motion`): animations drop to ~0 ms and bubbles/creature drift are not rendered.

## Descent animation v2 (Tiefgang)
Sequence after an answer: tier text pops with a **particle burst** (6 → 44 particles by tier; deep cut and krillion add a screen flash + shake) → 0.7 s later the **camera sinks** for 0.9–3.6 s depending on metres gained (`travelFor`), eased in/out; the krill tilts and **kicks**, leaves a **bubble trail**, **speed streaks** and fast **marine snow** layers rush upward, the HUD depth counter counts up in sync, a synthesized underwater **whoosh** plays, light rays fade out near the surface and darkness fades in; crossing into a new zone shows a **zone banner** with a chime. Resume/reload skips the travel. Everything is disabled by Reduce motion.
