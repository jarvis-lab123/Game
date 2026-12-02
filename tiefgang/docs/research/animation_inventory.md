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
