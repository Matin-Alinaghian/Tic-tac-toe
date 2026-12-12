# Database

SQLAlchemy 2.0 declarative models in `backend/app/models.py`. SQLite by default
(`backend/data/arena.db`), PostgreSQL in Docker.

## Tables

### users

| Column | Type | Notes |
| --- | --- | --- |
| id | int PK | |
| username | varchar(24) unique, indexed | 3–20 chars, `[A-Za-z0-9_]` |
| display_name | varchar(32) | shown in game |
| email | varchar(255) unique, nullable, indexed | optional |
| password_hash | varchar(255) nullable | bcrypt; null for guests |
| is_guest, is_active | bool | guests are unrated |
| is_banned | bool | set from the moderation queue; blocks login, tokens and sockets |
| rating | int | Elo, starts at 1000, floor 100 |
| xp | int | earned server side |
| wins, losses, draws | int | maintained on finish |
| streak, best_streak | int | |
| online_games, ai_hard_wins | int | achievement inputs |
| theme, piece_set, opponent_piece_set | varchar(24) | appearance sync |
| extra_settings | JSON | whitelisted scalars only |
| created_at, last_seen_at | timestamptz | |

### games

One row per finished match.

| Column | Notes |
| --- | --- |
| id | int PK |
| room_code | online room, nullable, indexed |
| mode | `ai` \| `local` \| `online` |
| board_type | `classic3` \| `classic4` \| `classic5` \| `ultimate` |
| difficulty | nullable, AI games |
| player_x_id / player_o_id / winner_id | FK → users, `ON DELETE SET NULL` |
| is_draw | bool |
| move_count | int |
| rating_delta | int (X seat's delta; 0 when unrated) |
| xp_awarded | int |
| created_at, finished_at | indexed |

### game_moves

| Column | Notes |
| --- | --- |
| id | PK |
| game_id | FK → games, `ON DELETE CASCADE`, indexed |
| move_no | int |
| mark | `X` \| `O` |
| board_index | nullable (Ultimate sub-board) |
| cell_index | int |
| created_at | |

Unique constraint `(game_id, move_no)`.

### achievements / user_achievements

`achievements` is seeded from the registry in `backend/app/achievements.py`
(id, name, description, xp_reward). `user_achievements` links user → achievement
with `unlocked_at`, unique on `(user_id, achievement_id)`, cascade delete.

### friendships

One row per pair, stored with the lower user id first.

| Column | Notes |
| --- | --- |
| id | PK |
| user_low_id / user_high_id | FK → users, cascade delete, indexed |
| created_at | |

Unique constraint `(user_low_id, user_high_id)`.

### friend_requests

| Column | Notes |
| --- | --- |
| id | PK |
| from_user_id / to_user_id | FK → users, cascade delete, indexed |
| status | `pending` \| `accepted` \| `declined` |
| created_at / responded_at | |

Unique constraint `(from_user_id, to_user_id)`: one row per direction. A repeat
request re-opens the same row instead of duplicating it.

### messages

One row per direct message.

| Column | Notes |
| --- | --- |
| id | PK |
| sender_id / recipient_id | FK → users, cascade delete, indexed |
| body | varchar(500) |
| created_at | indexed |
| read_at | null until the recipient opens the thread |

No thread table: a conversation is the pair `(sender, recipient)` and is derived
from messages. That keeps deletes and blocks simple; the trade-off is that the
thread list aggregates recent messages in Python.

### blocks

| Column | Notes |
| --- | --- |
| id | PK |
| blocker_id / blocked_id | FK → users, cascade delete, indexed |
| created_at | |

Unique constraint `(blocker_id, blocked_id)`. Blocking removes the friendship and
all pending requests in both directions.

### user_items

Cosmetics an account owns. The item catalogue and prices live in
`backend/app/store.py`, not in the database.

| Column | Notes |
| --- | --- |
| id | PK |
| user_id | FK → users, cascade delete, indexed |
| kind | `theme` or `piece` |
| item_id | id from the catalogue |
| paid | true when bought with XP; false for looks granted on migration |
| unlocked_at | |

Unique constraint `(user_id, kind, item_id)`. The spendable XP balance is the
account XP minus the sum of `paid` item prices, so a purchase never changes the
stored XP or the level.

### room_invites

A friend's invitation into a specific open room. The room is not stored here:
the code points at the in-memory arena.

| Column | Notes |
| --- | --- |
| id | PK |
| from_user_id / to_user_id | FK → users, cascade delete, indexed |
| code | varchar(8), room code |
| board_type | copied from the room |
| status | `pending` \| `accepted` \| `declined` \| `cancelled` \| `expired` |
| created_at | indexed, used for the 10-minute expiry |
| responded_at | null until answered |

Unique constraint `(from_user_id, to_user_id, code)`: a repeat invite re-opens
the same row with a fresh timestamp.

### reports

Player reports for moderation review. The reported player has no access.

| Column | Notes |
| --- | --- |
| id | PK |
| reporter_id / target_id | FK → users, cascade delete, indexed |
| reason | `harassment` \| `cheating` \| `spam` \| `offensive_name` \| `other` |
| details | varchar(500), nullable |
| status | `open` \| `reviewed` \| `actioned` \| `dismissed` |
| created_at | indexed, used for the three-per-day limit |

### daily_challenges

One row per UTC day, created on the first request of the day.

| Column | Notes |
| --- | --- |
| id | PK |
| day | `YYYY-MM-DD`, unique, indexed |
| board | JSON array of 9 cells (`null`, `X` or `O`) |
| turn | mark to move, always `X` today |
| win_in | 1 or 2 — X's own moves needed to force the win |
| xp_reward | 25 or 60 |
| created_at | |

### daily_solves

| Column | Notes |
| --- | --- |
| id | PK |
| user_id | FK → users, cascade delete, indexed |
| challenge_id | FK → daily_challenges, cascade delete, indexed |
| xp_awarded | what the claim paid |
| created_at | |

Unique constraint `(user_id, challenge_id)`: one claim per account per day. The
submitted move line is not stored; the server replays it before it pays.

## Relationships and deletion

- Games keep history when a user is removed (`SET NULL`), so the other player's
  record survives.
- Deleting a game removes its moves (cascade).
- Deleting a user removes their achievement rows (cascade).

## Migrations

Alembic is set up in `backend/migrations/` with one baseline revision. The
revision matches `app/models.py` exactly; `alembic check` reports no difference.
The database URL comes from the same settings as the app (`DATABASE_URL`), so
there is no second place to configure it.

```bash
cd backend

# New database: create the schema from the migrations
alembic upgrade head

# Existing database made by create_all: record the baseline once
alembic stamp head

# After changing a model: write a new revision and review it
alembic revision --autogenerate -m "add something"
alembic upgrade head

# Confirm models and migrations agree
alembic check
```

`init_db()` still runs `Base.metadata.create_all` at startup. That keeps a fresh
dev checkout zero-setup and keeps the test suite fast, but it never changes an
existing table. Treat Alembic as the authority for any database that holds real
data. SQLite migrations run in batch mode (`render_as_batch`), so column changes
rewrite the table instead of failing.

Docker and production start should run `alembic upgrade head` before the API
process, not rely on `create_all`.

## Indexes and constraints in use

- unique: `users.username`, `users.email`
- unique pairs: `(user_id, achievement_id)`, `(game_id, move_no)`,
  `(daily_solves.user_id, daily_solves.challenge_id)`
- indexed: `users.username`, `users.email`, `games.room_code`,
  `games.created_at`, `games.finished_at`, `game_moves.game_id`,
  `user_achievements.user_id`, `friendships.user_low_id`, `friendships.user_high_id`,
  `friend_requests.from_user_id`, `friend_requests.to_user_id`, `blocks.blocker_id`,
  `blocks.blocked_id`, `daily_challenges.day`, `daily_solves.user_id`,
  `daily_solves.challenge_id`, `room_invites.from_user_id`,
  `room_invites.to_user_id`, `room_invites.created_at`,
  `reports.reporter_id`, `reports.target_id`, `reports.created_at`,
  `user_items.user_id`
- unique: `(room_invites.from_user_id, room_invites.to_user_id,
  room_invites.code)`, `(user_items.user_id, user_items.kind, user_items.item_id)`

## Security

- Passwords: bcrypt, 12 rounds, 72-byte input cap.
- No secret or token is stored in the database.
- Online game state is never accepted from the client — only persisted after
  server validation.
