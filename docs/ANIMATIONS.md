# Motion, effects and sound

## Principles

- Every animation answers a question: where did my mark go, whose turn is it,
  who won.
- Nothing blocks input. Moves apply on click; animation follows the state.
- Duration: 120–600 ms. Springs for marks, easing for page frames.
- `prefers-reduced-motion` and the in-app switch both disable particles,
  springs and dash drawing.

## Animation map

| Event | Where | Effect |
| --- | --- | --- |
| Page enter | `App.MotionFrame` | Fade + 8 px rise, 220 ms |
| Mark placed | `Board.MarkCell` | Spring scale 0.55 → 1, slight rotation, 460/24 spring |
| Cell hover / press | `Board` | Scale 1.02 / 0.97, accent border on legal cells |
| Win cells | `Board` | Accent ring + outer glow, cell colour settles |
| Winning line | `Board` | SVG line with `pathLength=1`, dash offset drawn in 600 ms |
| Turn change | Player pills | Glow ring on the active seat, label switches to accent |
| Ultimate routing | Sub-board frames | Active board accent border and soft outer glow |
| Sub-board taken | Ultimate overlay | Large mark fades in over the closed board |
| Victory / defeat | `ResultOverlay` | Spring panel, medal badge spin-in, XP count-up |
| Victory particles | `ResultOverlay.Particles` | 28 theme-coloured pieces falling, 2.4 s |
| Toast | `Toaster` | 140 ms slide and fade |
| Theme change | `applyTheme` | CSS variables update; background transitions 300 ms |

## The XP count-up

`ResultOverlay` animates the awarded XP with a cubic ease over 750 ms, so the
number lands with the panel rather than appearing instantly.

## Sound design

All sounds are synthesised at runtime by `src/lib/audio.ts` (Web Audio). No audio
files means no licensing risk and no load delay.

| Event | Sound | Notes |
| --- | --- | --- |
| Button | Short triangle blip | 60 ms throttle |
| Place X / O | Rising / falling triangle + sine | Different pitch per mark |
| Turn | Two-tone sine | Used sparingly |
| Win | Four-note arpeggio | 800 ms throttle |
| Lose / draw | Falling / neutral pair | Never harsh |
| Achievement | Three-note sparkle | 500 ms throttle |
| Level / reward | Square arpeggio | |
| Error | Short saw fall | |
| Match start | Three rising notes | |
| Notify / connect | Two-tone | Emotes, reconnects |

### Mixing

- Separate buses for effects and music; master gain for mute.
- Music volume defaults to 35%, effects to 80%.
- Duplicate sounds inside their throttle window are dropped, so rapid clicking
  cannot stack oscillators.
- Browsers block audio until a gesture: the engine unlocks on the first
  `pointerdown` or `keydown`.
- Tab hidden → loop stops and context suspends; visible again → resumes.

### Music

A generated arpeggio pad per screen (home / match) with a scale chosen by theme
(`synth`, `space`, `soft`, `warm`, `pulse`, `organic`, `chip`, `epic`). Tempo and
register change with the mood; the `match` scene adds a soft low pulse. It is
intentionally quiet and sparse — it must never fight the game sounds.

## Performance

- Only `transform` and `opacity` animate on repeated elements.
- Particles are plain DOM nodes (28 max) and unmount with the overlay.
- The board re-renders on move only; pieces are memo-free but cheap SVG paths.
- Reduced motion removes all of the above except opacity fades.
