# Architecture

## Shape of the system

```
┌──────────────────────┐        HTTPS/JSON        ┌───────────────────────┐
│  apps/web (React)    │ ───────────────────────► │  backend (FastAPI)    │
│  engine · AI · UI    │ ◄─────────────────────── │  auth · games · API   │
│  Zustand · audio     │  WSS /ws/arena, /social  │  arena · inbox · DB   │
└──────────────────────┘                          └───────────┬───────────┘
                                                              │
                                                   ┌──────────▼──────────┐
                                                   │ SQLite (dev)        │
                                                   │ PostgreSQL (prod)   │
                                                   └─────────────────────┘
```

The browser is authoritative for nothing online. It renders state and sends
intents. The server validates, mutates, persists and broadcasts.

## Layers on the web side

| Layer | Files | Rule |
| --- | --- | --- |
| Rules | `src/game/engine.ts`, `src/game/ultimate.ts` | Pure functions, no React, no DOM |
| AI | `src/game/ai.ts` | Reads rules only; never touches UI |
| Session | `src/game/session.ts` | One board shape for local and server state |
| Local play | `src/game/useLocalMatch.ts` | AI turns, clock, finish reporting |
| Presentation | `src/ui/*` | Theme tokens, pieces, board, overlays |
| App state | `src/store/*` | Settings, progress, auth (persisted) |
| Transport | `src/lib/api.ts`, `src/lib/socket.ts` | Typed REST and WebSocket clients |

A page never imports the engine directly for rules — it renders a `Session`.

## Why the rules exist twice

`apps/web/src/game/engine.ts` and `backend/app/games/engine.py` implement the
same rules. This is deliberate:

- offline play must work with no server;
- online play must not trust the client.

Both files have tests that assert the same outcomes (win lines, illegal moves,
game-over lockout, Ultimate sub-board routing). Change one, change the other,
and both suites fail if they drift.

## Data flow: offline / AI

1. `GamePage` builds `LocalOptions` (board, mode, difficulty, seat, clock).
2. `useLocalMatch` holds a `Session`, runs AI turns on a timer, and applies
   moves through `playMove`.
3. Sound events fire from the hook (`placeX`, `placeO`, `win`, `lose`, `draw`).
4. On finish the result goes to `useProgress` (device stats) and, when signed
   in, to `POST /api/games/result` for server XP and achievements.

## Data flow: online

1. `OnlinePage` opens one `ArenaSocket` and creates/joins a room.
2. Server replies with `ROOM` snapshots. Each snapshot carries board type,
   status, full state, both seats and the viewer's mark.
3. A click sends `MAKE_MOVE`. The server validates and broadcasts a fresh
   snapshot to both seats and to any watchers. The client never mutates the
   board by itself online.
4. On finish the server writes the game, moves, rating and XP, then broadcasts
   the final snapshot. Rematch swaps marks and resets the board.

## Cups

`backend/app/realtime/tournaments.py` holds `TournamentHall`, the bracket state for
every cup, next to the arena. It owns three things: who is in a cup, which match
each player is in, and when the next round can start.

- A cup match does not invent a second game engine. `open_cup_match` creates a
  normal `Room` with `room.tournament = code`, seats both players, and the usual
  `MAKE_MOVE` path plays it.
- When the room finishes, `_finish` calls `cups.on_match_finished`, which records
  the winner and fills the next round. One worker owns the bracket, which is why
  the API must run with `WEB_CONCURRENCY=1`.
- Readiness is per pair: both players must send `TOURNAMENT_READY`, and a
  disconnect clears the ready flag so a stale press cannot open a room for a
  player who is gone.
- A cup room is not torn down when both seats drop; it waits for them, because
  the bracket still points at it.

## Per-player appearance

Themes and piece sets live in the client (`store/settings.ts`). The server stores
copies for cross-device sync only. Snapshots never include styling, so one
player's theme cannot leak into the other player's board.

## Failure behaviour

| Failure | Result |
| --- | --- |
| API unreachable | Offline play continues; leaderboard and auth show retry states |
| Socket drops | Exponential backoff reconnect (0.6 s → 8 s, 20 s heartbeat) |
| Rival drops | Server keeps the room for `ROOM_GRACE_SECONDS` (60 s), then awards the match |
| Tab hidden | Audio loop suspended, resumed on return |
| Bad token | 401 → client clears session |

## Known trade-offs

- Rooms and the matchmaking queue are in-process memory. One API instance is
  supported today; Redis (provisioned in Compose) is the next step for multi-worker.
- Routes are not code-split yet: one JS chunk of ~139 kB gzip. The engine and
  AI are small; the UI library dominates. Lazy routes are a listed follow-up.
- Weekly/monthly leaderboards aggregate recent games in Python over a bounded
  window. A SQL rollup table is the scale path.
