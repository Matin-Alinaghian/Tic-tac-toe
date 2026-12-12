# TicTac Arena

A social tic-tac-toe arena: themed board, animated play, synthesised sound, a
perfect offline AI, and server-ruled online matches.

- **Web app** — React + TypeScript + Vite + Tailwind v4 + Framer Motion + Zustand
- **API** — FastAPI + SQLAlchemy (async) + WebSocket, JWT auth, bcrypt
- **Database** — SQLite by default for zero-setup dev; PostgreSQL for Docker/prod

## What works today

| Area | State |
| --- | --- |
| 3×3, 4×4, 5×5, Ultimate Tic-Tac-Toe | Playable, rules tested on both sides |
| Offline AI (easy → expert) | Hard/Expert never lose on 3×3 (60-game proof test) |
| Local two-player mode | Playable |
| Turn clock (25 s per move) | Playable, timeout forfeits |
| Online play | Real: rooms, invite codes, quick match, rematch, emotes, reconnect grace |
| Accounts | Register, login, guest, guest → permanent conversion |
| Friends | Search, requests, accept/decline, remove, block, live online status |
| Direct messages | Friends only, unread badge, 20 messages/minute, pushed over a socket |
| Notification centre | Room invites, unread messages and friend requests in one page, badge in the nav |
| Room invites | Invite a friend from a waiting room; accept to join that room, 10-minute expiry |
| Reports | Report a player from a chat or an online match; stored for review, three per day |
| XP, levels, achievements, Elo | Computed and stored server side |
| Leaderboard | All-time, weekly, monthly |
| Daily challenge | One generated 3×3 puzzle a day, checked on the server, 25–60 XP |
| Themes / pieces | 8 themes, 9 piece sets, custom symbols, per-player look |
| Store | Unlock themes and piece sets with earned XP; ownership is checked on the server |
| Replay | Step through any finished online match; the moves come from the server |
| Spectator | Watch a live room by its code; the board stays read-only |
| Sound | Fully synthesised in the browser (Web Audio); no licensed media |
| Reduced motion | Manual switch plus OS preference |

Phases 6–8 of the master plan (native Android, tournaments, spectator, replay)
are **not** built. See `PROGRESS.md` and `docs/ROADMAP.md` for the honest list.

## Quick start (no Docker)

Requirements: Python 3.12+, Bun 1.3+ (or Node 20+ with npm).

```bash
# API
cd backend
python -m venv .venv
.venv/Scripts/activate        # Windows Git Bash. Use source .venv/bin/activate on macOS/Linux
pip install -r requirements.txt
cp ../.env.example ../.env
uvicorn app.main:app --reload --port 8000

# Web (second terminal)
cd apps/web
bun install
bun run dev
```

Open http://127.0.0.1:5173. Vite proxies `/api` and `/ws` to port 8000, so no
CORS setup is needed in dev.

The API creates `backend/data/arena.db` on first start and seeds the achievement
catalogue. Delete that file to start from scratch.

## Commands

| Task | Command |
| --- | --- |
| Web dev server | `cd apps/web && bun run dev` |
| Web typecheck | `cd apps/web && bun run typecheck` |
| Web build | `cd apps/web && bun run build` |
| Web tests (engine + AI) | `cd apps/web && bun test` |
| Browser smoke (Chrome, API must run) | `cd apps/web && bun run e2e` |
| API dev server | `cd backend && uvicorn app.main:app --reload` |
| API tests | `cd backend && python -m pytest` |
| Migrations | `cd backend && alembic upgrade head` (see `docs/DATABASE.md`) |

## Free hosting

Live: **https://tic-tac-toe.matinalinaghian.prod.page** (blitz.cloud, free plan,
one container from the root `Dockerfile` plus a Postgres database).
`docs/DEPLOYMENT.md` has that path and the Render alternative (`render.yaml`).

## Docker

```bash
cp .env.example .env       # set a real SECRET_KEY
docker compose -f docker-compose.reference up --build  # http://localhost:8080
```

Compose runs Postgres, Redis, the API, the static web build, and Nginx as the
edge proxy. Redis is provisioned for future matchmaking state; the current
arena keeps rooms in process memory (see `docs/DEPLOYMENT.md`).

## Repository layout

```
apps/web/            React app (game engine, AI, UI, stores)
backend/app/         FastAPI app (api, auth, games, realtime)
backend/tests/       pytest suite (engine, auth, API, two-socket realtime)
docs/                Architecture, API, WebSocket, rules, AI, testing, roadmap
infrastructure/      Dockerfiles and Nginx config
docker-compose.reference  Full local stack (reference; not the deploy path)
```

## Security notes

- Passwords are bcrypt-hashed; tokens are HS256 JWTs signed with `SECRET_KEY`.
- Every online move is validated by the server: turn, ownership, active
  sub-board, game-over, rate limit.
- XP and rating move only inside server transactions. Offline reports are
  capped at 120 rewarded matches per day.
- Secrets live in `.env` only. `.env` is git-ignored; `.env.example` holds
  placeholders.
