# WebSocket protocol

Endpoint: `WS /ws/arena?token=<jwt>`

The token is checked before `accept()`. A bad or expired token closes the socket
with code `4401`.

All frames are JSON objects with a `type` string.

## Client → server

| Type | Payload | Notes |
| --- | --- | --- |
| `CREATE_ROOM` | `{board: BoardType, starter?: "host"\|"guest"\|"random"}` | Creates a waiting room, 6-char code |
| `JOIN_ROOM` | `{code}` | Joins, or reconnects to your seat |
| `WATCH_ROOM` | `{code}` | Watches the room without a seat (spectator) |
| `QUICK_MATCH` | `{board}` | Queues for the first rival on the same board |
| `CANCEL_QUEUE` | — | Leaves the queue |
| `MAKE_MOVE` | `{index}` or `{board, cell}` | Classic and Othello use `index`, Connect Four sends the column as `index`, Ultimate uses `board` + `cell` |
| `REMATCH` | — | Both seats must send it |
| `LEAVE_ROOM` | — | Leaving mid-game forfeits |
| `EMOTE` | `{emoji}` | One of 😂 😮 👏 😢 🎉 🔥 🤝 😎 |
| `CREATE_TOURNAMENT` | `{board, size}` | `size` is 2, 4 or 8. Creates an open cup |
| `JOIN_TOURNAMENT` | `{code}` | Joins, or returns your cup if you are already in it |
| `LEAVE_TOURNAMENT` | — | Opens: leaves, or closes it for the host. Playing: refused |
| `TOURNAMENT_READY` | — | You are ready for your current cup match |
| `PING` | — | Answered with `PONG` |

`BoardType` = `classic3` | `classic4` | `classic5` | `ultimate` | `othello` |
`connect4`.

## Server → client

| Type | Payload |
| --- | --- |
| `WELCOME` | `{player: {username, display_name, rating, is_guest}}` |
| `ROOM` | Full snapshot (below) |
| `QUEUED` | `{board}` |
| `QUEUE_CANCELLED` | — |
| `GAME_START` | `{code}` |
| `ERROR` | `{code, message}` |
| `EMOTE` | `{emoji, from}` |
| `ROOM_CLOSED` | — |
| `RIVAL_OFFLINE` | `{name}` |
| `RIVAL_BACK` | `{name}` |
| `TOURNAMENT` | Cup snapshot (below) |
| `TOURNAMENT_CLOSED` | `{code, reason}` |
| `PONG` | `{t}` |

### ROOM snapshot

```json
{
  "type": "ROOM",
  "code": "ABC123",
  "board_type": "classic3",
  "status": "playing",
  "state": {
    "kind": "classic",
    "board": ["X", null, null, "O", null, null, null, null, null],
    "turn": "X",
    "moves": 2,
    "result": { "status": "playing", "winner": null, "line": null }
  },
  "you": { "mark": "X", "slot": "host" },
  "tournament": null,
  "players": [
    { "slot": "host", "username": "ana", "display_name": "Ana", "rating": 1042,
      "mark": "X", "connected": true, "rematch": false },
    { "slot": "guest", "username": "bo", "display_name": "Bo", "rating": 998,
      "mark": "O", "connected": true, "rematch": false }
  ]
}
```

Ultimate states use `kind: "ultimate"` with `boards` (9×9), `subs` (9),
`active`, `last`, and `result.boards_line`. Othello states use
`kind: "othello"` with a flat 64-cell `board`, `size: 8`, `last: {index}` and
`passed: true` when a side had no move and the turn passed back. Connect Four
states use `kind: "connect4"` with a flat 42-cell `board` (7 columns × 6 rows,
row 0 on top), `last: {index}` and `result.line` on a win. A forfeit adds
`result.forfeit: true`.

## Error codes

`rate_limited`, `bad_json`, `bad_payload`, `unknown_type`, `bad_board`,
`room_not_found`, `room_full`, `already_in_room`, `no_room`, `no_seat`,
`game_over`, `not_your_turn`, `out_of_range`, `cell_taken`, `wrong_board`,
`illegal_move` (Othello move that flips no discs), `column_full` (Connect
Four), `bad_emoji`, `bad_size`,
`cup_limit`, `cup_not_found`, `cup_full`, `cup_started`, `cup_locked`, `no_cup`,
`already_in_cup`.

The server refuses to broadcast state after a rejected move — only the sender
gets `ERROR`.

## Server-side validation

Every `MAKE_MOVE` is checked for: room membership, seat, game status, tumble
order, cell range, cell emptiness, and (Ultimate) the active sub-board. The state
is then recomputed and the result decided by the server.

## Rooms and reconnect

- One active room per user.
- A watcher gets the same `ROOM` snapshots, with `you.slot: "spectator"` and
  `you.mark: null`. Watchers cannot send `MAKE_MOVE`, `EMOTE` or `REMATCH`,
  and `LEAVE_ROOM` from a watcher never forfeits the match. At most 25 watchers
  per room; a player in a room cannot watch another room.
- On connect, an existing room is reattached automatically: the new socket takes
  the seat, the rival sees `RIVAL_BACK`, and the returning player gets a `ROOM`
  snapshot at once.
- On disconnect, the rival sees `RIVAL_OFFLINE`; the seat is kept for
  `ROOM_GRACE_SECONDS` (60 s). If the player does not return, the match is
  awarded to the rival by forfeit and the room closes.
- If both seats are gone, the room is removed at once, except a cup room: the
  bracket keeps it open so both players can return to the same board.
- A room is removed after `LEAVE_ROOM`, and both clients receive `ROOM_CLOSED`.

## Cups

A cup is a knockout bracket for 2, 4 or 8 players. The bracket lives in memory
next to the rooms. Each match of a cup runs in a real arena room, so the board,
the clocks and the result come from the same code as any other online game.

1. The host sends `CREATE_TOURNAMENT`; the server answers with a `TOURNAMENT`
   snapshot and a 6-character code.
2. Players send `JOIN_TOURNAMENT` with that code. A full cup starts at once and
   the bracket is built: rounds of pairs, seeded by join order.
3. For each match both players send `TOURNAMENT_READY`. When the pair is ready
   the server opens a room, seats them, and sends `ROOM` + `GAME_START` to both.
   `your_match.room` then holds the room code; the client opens
   `/online?room=<code>`.
4. On the final move the server records the game, marks the winner, builds the
   next round when both sides of it are known, and broadcasts the new bracket.
   The last winner gets `status: "finished"`, `champion`, and 150 bonus XP.
5. `LEAVE_TOURNAMENT` in an open lobby removes the player; if the host leaves,
   the cup closes and every member gets `TOURNAMENT_CLOSED`. During play it is
   refused (`cup_locked`). A finished cup is dropped from memory 30 minutes
   after the last match.

### TOURNAMENT snapshot

```json
{
  "type": "TOURNAMENT",
  "code": "CUP234",
  "board": "classic3",
  "size": 4,
  "status": "playing",
  "host": "Ana",
  "host_id": 12,
  "you": 12,
  "members": [
    { "id": 12, "username": "ana", "display_name": "Ana", "rating": 1042, "online": true }
  ],
  "rounds": [
    [
      {
        "round": 0,
        "index": 0,
        "a": { "id": 12, "name": "Ana" },
        "b": { "id": 19, "name": "Bo" },
        "winner": null,
        "room": "ABC123",
        "ready": [12]
      }
    ]
  ],
  "champion": null,
  "your_match": {
    "round": 0,
    "index": 0,
    "room": "ABC123",
    "ready": [12],
    "opponent": { "id": 19, "display_name": "Bo", "online": true }
  }
}
```

`status` is `open`, `playing` or `finished`. A solo player who has no match in
the current round gets `your_match: null` and waits for the other results.

## Limits

- 20 messages per second per connection; excess is answered with `rate_limited`.
- Messages over the frame limit or malformed JSON are rejected without closing
  the socket.
- Rematch resets the board only when both seats ask; marks swap, so the loser
  moves first in the new round.

## Social socket

Endpoint: `WS /ws/social?token=<jwt>`

A second socket, separate from the arena, so every signed-in client receives
account events even when it is not in a room. The token is checked before
`accept()`; a bad token closes with `4401` (the browser sees a 403 handshake).

Server → client:

| Type | Payload |
| --- | --- |
| `message` | `{id, body, created_at, from: {username, display_name}}` |
| `friend_request` | `{id, created_at, person: Person}` |
| `room_invite` | `{id, code, board_type, created_at, from: {username, display_name}}` |
| `pong` | — |

- The client sends `{"type":"PING"}` every 25 s; the server answers `pong`.
- Chat `POST /api/chat/{username}`, a new friend request and
  `POST /api/arena/invites` push to the target user after the database commit.
- A room invite only carries the room code; accepting it calls
  `POST /api/arena/invites/{id}/accept` and then joins the room over `/ws/arena`.
- A user can have several sockets open (tabs); each one gets a copy.
- The socket registers the user as online for friend status.
- Events live in process memory, so this is single-worker today, like the arena.
