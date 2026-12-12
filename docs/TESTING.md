# Testing

## Suites

| Suite | Location | Runner | Count |
| --- | --- | --- | --- |
| Rules engine | `apps/web/src/game/engine.test.ts` | `bun test` | 21 |
| AI + Ultimate | `apps/web/src/game/ai.test.ts` | `bun test` | 13 |
| Server rules | `backend/tests/test_engine.py` | pytest | 6 |
| Auth and profiles | `backend/tests/test_auth.py` | pytest | 9 |
| Games, XP, awards, ranks | `backend/tests/test_api.py` | pytest | 6 |
| Friends, blocks, presence | `backend/tests/test_friends.py` | pytest | 8 |
| Chat | `backend/tests/test_chat.py` | pytest | 7 |
| Realtime end-to-end | `backend/tests/test_ws.py` | pytest | 3 |
| Phase 4 (invites, reports) | `backend/tests/test_phase4.py` | pytest | 5 |
| Inbox push socket | `backend/tests/test_inbox.py` | pytest | 3 |
| Daily challenge | `backend/tests/test_daily.py` | pytest | 6 |
| Store | `backend/tests/test_store.py` | pytest | 5 |
| Replay | `backend/tests/test_replay.py` | pytest | 3 |
| Spectators | `backend/tests/test_watch.py` | pytest | 2 |
| Moderation queue | `backend/tests/test_moderation.py` | pytest | 1 |
| Browser smoke | `apps/web/e2e/smoke.e2e.ts` | Playwright | 5 |

```bash
cd apps/web && bun test        # 34 tests
cd backend && python -m pytest # 66 tests
cd apps/web && bun run e2e     # 5 browser tests (Chrome; API must run)
```

## What the tests actually prove

**Web rules** — all 8 win lines, split marks are not a win, draws, no move after
the end, immutability of input boards, 4×4 needs four, 5×5 has 28 lines, move
validation errors.

**AI** — Hard and Expert stay unbeaten over 60 games each (both seats), take an
immediate win, block an immediate threat, and return legal moves on 4×4/5×5 and
Ultimate. Ultimate routing invariants are checked over random legal play.

**Server rules** — Python parity: win lines, illegal moves, game-over lockout,
Ultimate forced board and meta win.

**Auth** — register, duplicate username (case-insensitive), weak password,
invalid username, login success/failure, missing token, guest creation, guest →
permanent conversion (and refusing a second conversion), settings patch, public
profile and 404.

**API** — offline result awards XP and `first_victory`, awards are not repeated,
award listing, the 120-match daily cap stops XP but keeps recording, history,
leaderboard excludes guests, invalid period rejected, health.

**Realtime** — two real WebSocket clients: create room, join, five moves to a
win, rejected move after the end, rematch by both seats, emote delivery, leave
forfeit, database persistence of both results (host win + guest forfeit win),
Ultimate illegal routing, and quick-match pairing.

**Chat** — friends-only access, history flags from both sides, unread counter and
mark-read, thread list contents, block closing the chat, body validation, self
chat, unknown player, and the 20-per-minute limit.

**Moderation** — admin-only queue and status changes, state filters, unknown id
and state, ban stops login, an old token and the arena socket, then unban
restores login and the socket.

**Friends** — search auth, self/guest exclusion and LIKE escaping; request,
duplicate rejection, mutual lists after accept, decline, cancel, accepting
someone else's request; remove; block removing friendship and blocking both
directions; unblock restoring requests; presence shown online while a socket is
open and offline after it closes.

**Browser smoke** (`apps/web/e2e/smoke.e2e.ts`) — real Chrome against the dev
servers, no mocks:

1. Landing answers 200, has the page title and a sign-in link.
2. Sign up through the form, open the AI board, place a mark, and the AI
   answers with a second mark.
3. Two separate browser contexts sign up, one creates a private room, the other
   joins with the code, one moves, and both boards show move 1.
4. Store: three AI wins give XP through the result endpoint, the UI unlocks the
   120 XP look, the balance falls by 120 and total XP stays the same.
5. Friends: search, request and accept; the host invites the friend from the
   waiting room; the friend joins from `/notifications` and both boards open.

`playwright.config.ts` uses `channel: 'chrome'`, so no browser download is
needed, and it reuses an already running Vite server. The `*.e2e.ts` name keeps
these files out of `bun test`.

## Not tested automatically

- Visual/animation correctness (manual check in the browser).
- Audio output (the engine is exercised, sound is not asserted).
- Docker Compose (not available on the dev machine; config is reviewed by hand).

These gaps are recorded in `PROGRESS.md`. The listed items are not claimed as
verified.

## Manual smoke test

1. `cd apps/web && bun run dev`, `cd backend && uvicorn app.main:app --reload`.
2. Open http://127.0.0.1:5173 → landing renders, theme switch works.
3. Play the AI on Hard: the AI must draw or win, never lose.
4. Sign up, play an online room in two browser windows with two accounts:
   moves mirror, rematch works, leaving forfeits. (Automated: `bun run e2e`.)
5. Settings: change theme and pieces, reload, choices persist and sync to the
   account.
