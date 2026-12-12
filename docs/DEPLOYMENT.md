# Deployment

## Local, no Docker

See `README.md`. Two processes: uvicorn on 8000, Vite on 5173. The Vite dev
server proxies `/api` and `/ws`, so no CORS work is needed.

## Free hosting: Render

`render.yaml` at the repository root describes three pieces:

| Piece | Host | Free plan notes |
| --- | --- | --- |
| API (FastAPI) | Render web service | sleeps after 15 minutes without traffic; first request is slow |
| Web (static) | Render static site | CDN, SPA rewrite to `index.html` |
| Postgres | Render database | 1 GB; **expires 30 days after creation** |

Because the arena, queue and presence live in process memory, the API must stay
single-worker. The blueprint sets `WEB_CONCURRENCY=1`.

### Steps

1. Push this repository to GitHub.
2. In Render choose **New > Blueprint**, pick the repository and apply
   `render.yaml`. Nothing else to type: the blueprint creates the database and
   passes its connection string to the API as `DATABASE_URL`.
3. Wait for both deploys. The API runs `alembic upgrade head` before uvicorn, so
   the database gets every table.
4. Open the web URL, register, and check `/api/health` on the API URL.
5. To get the report review screen, add `ADMIN_USERNAMES` (your game usernames,
   comma separated) to the API service in the dashboard, then redeploy.

The blueprint fills `CORS_ORIGINS`, `VITE_API_URL` and `VITE_WS_URL` with the
hostnames `tictac-arena-api` and `tictac-arena-web`. If Render gives other
hostnames (a name is already taken), edit those three variables and redeploy:
the web build bakes the two `VITE_` values into the bundle.

### Keep the data past 30 days

The free Render database expires after 30 days. Before that, create a project
at neon.tech, copy its connection string (starts with `postgresql://`, ends
with `?sslmode=require`), and set it as `DATABASE_URL` on the API service. The
backend rewrites it to `postgresql+asyncpg://…?ssl=require` itself, so paste it
unchanged. Then delete the Render database from the blueprint.

## Docker Compose

```bash
cp .env.example .env
# set SECRET_KEY to a long random value; optionally set CORS_ORIGINS
docker compose up --build
```

Services:

| Service | Port | Purpose |
| --- | --- | --- |
| db | internal | PostgreSQL 16 |
| redis | internal | Provisioned for matchmaking state; not read yet |
| api | 8000 | FastAPI (asyncpg) |
| web | internal | Static build served by Nginx |
| nginx | 8080 | Edge: `/api` and `/ws` to API, `/` to web |

The edge config sits in `infrastructure/nginx/nginx.conf` and handles the
WebSocket upgrade.

### Environment variables

| Name | Default | Notes |
| --- | --- | --- |
| `APP_ENV` | `dev` | `test` disables HTTP rate limits |
| `SECRET_KEY` | insecure dev value | **must** be replaced in production |
| `ACCESS_TOKEN_TTL_MINUTES` | 10080 | 7 days |
| `DATABASE_URL` | `sqlite+aiosqlite:///./data/arena.db` | Postgres is accepted as `postgresql://` too; the app rewrites it for asyncpg |
| `CORS_ORIGINS` | `http://127.0.0.1:5173,…` | comma separated |
| `REDIS_URL` | `redis://localhost:6379/0` | reserved |
| `ROOM_GRACE_SECONDS` | 60 | reconnect window |
| `ADMIN_USERNAMES` | empty | comma-separated usernames that can open `/admin/reports` |
| `VITE_API_URL`, `VITE_WS_URL` | empty | empty = same origin (recommended) |

## Production checklist

- [ ] Strong `SECRET_KEY`, rotated out of any shared channel.
- [ ] PostgreSQL instead of SQLite; backups scheduled.
- [ ] Alembic migration baseline before real user data (`docs/ROADMAP.md`).
- [ ] Single API worker, or move rooms/queue to Redis first. The arena lives in
      process memory; two workers would split rooms.
- [ ] TLS terminated at the edge; `wss://` for the socket.
- [ ] CORS restricted to the real web origin.
- [ ] Access logs and error tracking enabled.
- [ ] `np`/`npx`-free build: the web image builds with Bun, runs Nginx.

## Known limits of this config

Docker is not installed on the development machine where this repository was
built, so `docker compose up` has **not** been executed here. The Dockerfiles,
Compose file and Nginx config are written and reviewed but unverified. Verify
them before relying on them.

The Render/Neon path is written but not executed here either: it needs accounts
and a push to GitHub. The URL rewrite for Neon is covered by
`backend/tests/test_config_url.py`.

## Android

Not built. There is no Java/Android SDK on the build machine. The API and socket
protocol are platform independent, so a Kotlin/Compose client can talk to the
same endpoints without changes. See `docs/ROADMAP.md` phase 6 for the intended
architecture.
