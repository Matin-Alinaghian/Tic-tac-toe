# REST API

Base URL in dev: `http://127.0.0.1:8000` (the web dev server proxies `/api`).
Interactive docs: `GET /docs` (OpenAPI from FastAPI).

Auth: `Authorization: Bearer <jwt>`. Tokens last 7 days by default
(`ACCESS_TOKEN_TTL_MINUTES`).

Errors are `{"detail": "<message>"}` with a meaningful status code. Validation
errors use FastAPI's 422 shape; the web client flattens `msg` values.

## Health

`GET /api/health` → `{ "status": "ok", "env": "dev", "rooms": 0 }`

## Auth

| Method & path | Body | Result |
| --- | --- | --- |
| `POST /api/auth/register` | `{username, password, email?, display_name?}` | 201 `TokenOut` |
| `POST /api/auth/login` | `{identifier, password}` | `TokenOut` (identifier = username or email) |
| `POST /api/auth/guest` | `{display_name?}` | 201 `TokenOut`, `user.is_guest = true` |
| `POST /api/auth/convert` | `{username, password, email?}` | `TokenOut`, guest becomes permanent |
| `GET /api/auth/me` | — | `UserPrivate` |
| `POST /api/auth/logout` | — | 204 (client drops the token) |

`TokenOut` = `{access_token, token_type: "bearer", user: UserPrivate}`.

Failure codes: 401 wrong credentials or expired token, 409 username/email taken,
422 weak password or invalid username/email, 429 rate limited.

Password rules: 8–64 characters, at least one non-letter. Username: 3–20 of
`[A-Za-z0-9_]`.

## Users

| Method & path | Body | Result |
| --- | --- | --- |
| `PATCH /api/users/me/settings` | `{display_name?, theme?, piece_set?, opponent_piece_set?, extra_settings?}` | `UserPrivate` |
| `GET /api/users/me/history?limit=30` | — | `GameHistoryItem[]` |
| `GET /api/users/{username}` | — | `UserPublic` (404 if missing) |

`extra_settings` accepts flat scalar values only, each value stringified ≤ 64
characters. This blocks payload bloat and nested abuse.

## Games

`POST /api/games/result` — records an offline or AI match for the signed-in user.

```json
{
  "board_type": "classic3",
  "mode": "ai",
  "result": "win",
  "move_count": 5,
  "difficulty": "hard"
}
```

`board_type` is `classic3`, `classic4`, `classic5`, `ultimate`, `othello` or
`connect4` (up to 64 cells, so `move_count` stays within the 81 cap).

Response:

```json
{ "xp_awarded": 50, "xp_total": 120, "level": 2, "unlocked": ["first_victory"] }
```

XP is decided here, never by the client. Rewards stop after 120 offline matches
in 24 hours; the match is still stored. Online results are written by the
WebSocket server, not by this endpoint.

`GET /api/games/{id}/replay` returns the saved moves of a finished online match
to its two players only (404 for anyone else). `ReplayOut`:

```json
{
  "id": 36, "board_type": "classic3", "room_code": "ABC123",
  "finished_at": "2026-12-10T22:26:33Z", "starter": "X", "you": "X",
  "x": {"username": "ana", "display_name": "Ana"},
  "o": {"username": "bo", "display_name": "Bo"},
  "moves": [{"mark": "X", "index": 0, "board": null, "cell": 0}],
  "status": "won", "winner": "X"
}
```

Classic and Othello moves use `index`; Connect Four stores the chosen column in
`index`; Ultimate moves use `board` and `cell`. Othello replays rebuild every
flip, and Connect Four replays rebuild every drop, from the stored move list.
Offline and AI matches store only their move count, so their replay answers 409.

## Leaderboard

`GET /api/leaderboard?period=all|weekly|monthly&limit=50`

`LeaderboardRow[]`: `{rank, username, display_name, rating, level, wins, losses,
draws, points}`.

- `all` — registered accounts ordered by Elo rating.
- `weekly` / `monthly` — points from online matches in the window
  (3 per win, 1 per draw). Guests never appear.

## Achievements

`GET /api/achievements` (auth) → `{achievements: [...], unlocked_count, total_count}`

Each item: `{id, name, description, xp_reward, icon, unlocked, unlocked_at}`.
The endpoint also sweeps for newly earned awards and commits their XP, so a
finished match cannot leave a reward unclaimed.

## Friends

All routes need a bearer token. `Person` = `{id, username, display_name, rating,
level, online, relationship, win_rate, last_seen_at}` where `relationship` is
`none` | `friend` | `pending_in` | `pending_out` | `blocked` | `self`.

| Method & path | Body | Result |
| --- | --- | --- |
| `GET /api/users/search?q=` | — | `{people: Person[]}` (2–32 chars, excludes self and guests, LIKE escaped) |
| `GET /api/friends` | — | `{people: Person[]}`, online first |
| `GET /api/friends/summary` | — | `{friends, incoming, outgoing, unread, invites}` for the nav badges |
| `GET /api/friends/requests` | — | `{incoming: [...], outgoing: [...]}` |
| `POST /api/friends/requests` | `{username}` | 201 `FriendRequestItem`, or 409 when friends/already sent/pending from the other side |
| `POST /api/friends/requests/{id}/accept` | — | `Person` with `relationship: friend` |
| `POST /api/friends/requests/{id}/decline` | — | 204 |
| `DELETE /api/friends/requests/{id}` | — | 204 (cancel own request) |
| `DELETE /api/friends/{username}` | — | 204, 404 when not friends |
| `POST /api/friends/block` | `{username}` | `Person`, removes friendship and open requests |
| `DELETE /api/friends/block/{username}` | — | 204 |

Rules: no self requests, no duplicate friendship, a blocked pair cannot send
requests in either direction. Online status comes from the live socket registry
(`app/presence.py`) and is only accurate for one API process.

## Chat

Friends-only direct messages. Plain text, stored verbatim, rendered as text.

| Method & path | Body | Result |
| --- | --- | --- |
| `GET /api/chat/threads` | — | `{threads: [{person, last_body, last_at, unread}]}` newest first |
| `GET /api/chat/{username}?limit=50&before_id=` | — | `{person, messages, can_reply}` oldest → newest |
| `POST /api/chat/{username}` | `{body}` | 201 `MessageOut` |
| `POST /api/chat/{username}/read` | — | 204, marks the partner's messages read |

`MessageOut` = `{id, body, from_me, created_at, read_at}`.

Rules and limits:

- both players must be friends (403 otherwise); a block closes the chat both ways
- body 1–500 characters after trimming (422 otherwise)
- 20 messages per sender per minute (429 with `Retry-After`)
- unread count is also returned by `GET /api/friends/summary` for the nav badge

Delivery is pushed over `WS /ws/social` (see `docs/WEBSOCKET.md`). The thread
and the badge still refresh slowly (20 s / 10 s) as a backstop.

## Store

| Method & path | Body | Result |
| --- | --- | --- |
| `GET /api/store` | — | `{xp, xp_available, items: StoreItem[]}` |
| `POST /api/store/{theme\|piece}/{id}/unlock` | — | `StoreOut` |
| `POST /api/store/{theme\|piece}/{id}/equip` | — | `StoreOut` |

`StoreItem` = `{kind, id, name, hint, price, owned, equipped}`.

Rules:

- free items (`price: 0`) are owned from the start
- the spendable balance is `xp - price of paid unlocks`; buying does not lower
  `xp` or the level
- unlocking without enough XP is 400, a second unlock is 409
- equipping a locked item is 403; equipping sets the theme or the own piece set
- `PATCH /api/users/me/settings` rejects locked themes and piece sets with 403
  and unknown ids with 422
- on the first store request the account's current theme and piece sets are
  granted for free, so an older account keeps its look

## Arena invites

A friend can invite you into the open room they are waiting in. The room itself
lives in the WebSocket server, so the invite only carries its code.

| Method & path | Body | Result |
| --- | --- | --- |
| `GET /api/arena/invites` | — | `{incoming: [RoomInvite], outgoing: [RoomInvite]}` |
| `POST /api/arena/invites` | `{username, code}` | 201 `RoomInvite` |
| `POST /api/arena/invites/{id}/accept` | — | `{code}` — then join that room over `/ws/arena` |
| `POST /api/arena/invites/{id}/decline` | — | 204 |
| `DELETE /api/arena/invites/{id}` | — | 204 (sender cancels) |

`RoomInvite` = `{id, code, board_type, person, created_at}`.

Rules:

- only friends can be invited; a blocked pair cannot (403)
- the sender must host that room, it must still be `waiting`, and the receiver
  must not be in another match (409 otherwise)
- one pending invite per sender, receiver and room (409 on a repeat)
- invites expire after 10 minutes, and disappear when the room closes
- a new invite is pushed over `/ws/social` as `room_invite`

## Reports

| Method & path | Body | Result |
| --- | --- | --- |
| `POST /api/reports` | `{username, reason, details?}` | 201 `{id, reason, status, created_at}` |
| `GET /api/reports/mine` | — | the caller's last 20 reports |

`reason` is one of `harassment`, `cheating`, `spam`, `offensive_name`, `other`.
`details` is optional, up to 500 characters. No self reports (400), three reports
per reporter per 24 hours (429). The reported player is never told.

### Moderation queue

Admins are the usernames in `ADMIN_USERNAMES` (comma-separated, case-insensitive).
`UserPrivate.is_admin` tells the client whether to show the queue link.

| Method & path | Body | Result |
| --- | --- | --- |
| `GET /api/reports?state=open` | — | newest 100 reports; `state` is `open`, `reviewed`, `actioned`, `dismissed` or `all` |
| `PATCH /api/reports/{id}` | `{status}` | `ReportOut` with the new status |
| `POST /api/reports/{id}/ban` | — | bans the reported player, marks the report `actioned` |
| `POST /api/reports/{id}/unban` | — | lifts the ban, marks the report `reviewed` |

A report row has `{id, reason, details, status, created_at, reporter, target,
target_banned}`, where `reporter` and `target` are `{username, display_name}`.
Non-admins get 403, an unknown id 404, an unknown state 422.

A banned account gets 403 from every request that carries a token, 403 from
login, and the arena and social sockets close it at once. Unban restores the
account without a new password.

## Daily challenge

The puzzle is a 3×3 position with X to move where X can force a win in one or two
of his own moves. It is generated once per UTC day from a date seed, stored in
`daily_challenges`, and checked on the server.

| Method & path | Body | Result |
| --- | --- | --- |
| `GET /api/daily` | — | `{day, board, turn, win_in, xp_reward, solved, solved_at}` |
| `POST /api/daily/solve` | `{moves: [int]}` | `{xp_awarded, xp_total, level, unlocked}` |

Rules:

- `moves` is the full line from X's first move, alternating X and O, 1–9 cells.
- The first move must be one that forces the win (`win_in`), every move must be
  legal, and the line must end with an X win inside the limit (422 otherwise).
- One solve per account per day; a second call returns 409.
- The reward is 25 XP for a one-move puzzle and 60 XP for a two-move puzzle, paid
  once. Achievements that the new XP unlocks are returned in `unlocked`.
- Authentication is required (401 otherwise).

## Rate limits

Per IP and path, 60-second window: register 10, login 20, guest 15, everything
else 240. Exceeding returns 429 with `Retry-After`. Tests run with limits off
(`APP_ENV=test`).
