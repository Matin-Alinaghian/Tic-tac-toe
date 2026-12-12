# Roadmap

Status at hand-off: phases 1–5 and 7 are built; 6 and most of 8 are not.

## Phase 1 — Shell, engine, AI, look and sound ✅

- Monorepo skeleton, Vite/React/TS/Tailwind app
- Rules engine (3×3, 4×4, 5×5, Ultimate) with tests
- AI: easy, medium, hard, expert (unbeatable on 3×3) with tests
- Theme system (8 themes), piece system (9 sets), custom symbols
- Board, win line, result overlay, particles, toasts
- Synthesised sound effects and ambient music, volume controls
- Reduced-motion support, responsive layout

## Phase 2 — Backend, database, auth, guests ✅

- FastAPI app, async SQLAlchemy, SQLite/Postgres
- Register, login, JWT, bcrypt, rate limits
- Guest accounts, guest → permanent conversion, settings sync
- Public profiles, match history, XP, achievements, Elo

## Phase 3 — Realtime ✅

- WebSocket arena: create/join/quick match, server validation
- Rematch with swapped marks, emotes, presence, reconnect grace, forfeit
- Persistence of online games and moves

## Phase 4 — Social ✅

Done: online invite links, emotes, presence, guest conversion, friends list,
player search, friend requests (send, accept, decline, cancel), remove friend,
block/unblock, live online status, incoming-request badge, direct messages with
unread counts and mark-read, real-time chat and friend-request push over a
per-user socket, a notification centre (`/notifications`) that gathers room
invites, unread messages and friend requests, friend invites into the sender's
open room (10-minute expiry, pushed live), and player reports with a daily limit.

## Phase 5 — Progression ✅

Done: XP, levels, achievements with rewards, all-time/weekly/monthly
leaderboards, history, daily challenge (server-generated, server-checked, one XP
claim per day), and a cosmetic store: server-owned catalogue, XP balance,
per-account ownership, unlock and equip, locked looks rejected in settings.

## Phase 6 — Android 🔜

Plan: Kotlin + Jetpack Compose, MVVM, Ktor client, DataStore for settings and
guest session, Room for offline history, `OkHttp` WebSocket for the arena, shared
contracts from `docs/API.md` and `docs/WEBSOCKET.md`. A pixel-art port of the
same theme tokens keeps the look consistent.

## Phase 7 — Advanced modes 🔜

Done: replay playback, spectator mode and cups. Online moves were already
persisted; `GET /api/games/{id}/replay` and the `/replay/:id` page rebuild the
match for both players, with step, play and a move list. `WATCH_ROOM` lets any
signed-in user watch a live room by its code with the same live snapshots,
read-only.

Cups are knockout brackets for 2, 4 or 8 players. The bracket lives in the API
process (`backend/app/realtime/tournaments.py`), each match runs as a real arena
room, both players press Ready to open it, and the champion earns 150 XP. The
`/tournament` page shows the lobby, the bracket and your next match.

## Phase 8 — Hardening 🔜

Done: Alembic baseline migration (async env, settings-driven URL, batch mode on
SQLite).
Not done:

- Redis-backed rooms/queue for multi-worker
- Route-level code splitting and an asset budget check
- Playwright smoke tests, visual regression, accessibilty audit
- CSP, HSTS, structured logging, error tracking
- Load test the socket layer
- Web Worker AI for larger boards

## Deliberate omissions

Nothing in the UI claims a feature that is not wired. Settings that would be
fake (store, language switch) are absent rather than decorative.
