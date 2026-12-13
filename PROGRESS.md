# Progress

Last updated: 2026-12-13

## Current phase

Phases 1–5 and 7 are complete. Phase 4 added friends, presence, direct chat, a
notification centre, friend invites into an open room, and player reports. Chat,
friend requests and room invites are pushed over a per-user socket. Phase 5 has
XP, achievements, leaderboards, history, a server-checked daily challenge and a
cosmetic store with per-account ownership. Phase 7 has replay playback, spectator
mode, a moderation queue for reports, and cups: knockout brackets for 2, 4 or 8
players where each match is a real arena room. Phase 6 (Android) and most of
phase 8 (hardening) are not started. The web app and API run locally and are
tested.

Connect Four 7×6 also joins offline, same-device and online play, with four AI
levels, gravity drops, Hint, Undo and server-checked columns.

Othello 8×8 now joins the offline, same-device and online modes: legal-move
hints, disc flips, automatic pass turns, a live disc count and the same four AI
levels. The server owns online Othello rooms, quick matches and cup matches,
and refuses illegal captures. It uses the existing theme tokens, piece sets and
XP/history pipeline; online replays replay through the same session code.

## Verified in this session

| Check | Result |
| --- | --- |
| `cd apps/web && bun run typecheck` | Pass (strict, 0 errors) |
| `cd apps/web && bun test` | Pass — 47 tests |
| `cd apps/web && bun run build` | Pass — 500 kB JS, 153 kB gzip |
| `cd backend && python -m pytest` | Pass — 71 tests (includes 3 cup tests: a 2-player cup to the champion and XP, a 4-player bracket that advances, and the cup rules/errors) |
| `cd apps/web && bun run e2e` | Pass — 6 Chrome smoke tests (landing, sign-up + one AI move, two-player room, store purchase with XP, friend invite into a room, and a 2-player cup from lobby to champion) |
| API dev server | Starts on 127.0.0.1:8000 |
| Vite dev server | Starts on 127.0.0.1:5173, landing page renders |
| Two-client online match | Proven by pytest (create, join, 5 moves, win, rematch, emote, forfeit, DB write) |
| Browser: AI match | Clicked a cell; AI answered at the centre; turn returned to the player |
| Browser: sign up | Real form + API through the Vite proxy → redirected to /home with a session |
| Browser: online lobby | Socket reported `Connected`; creating a private room returned a 6-character code |
| Browser: friends | Search found a second account; request showed as Sent; accept from the UI produced “2 friends”; the nav badge showed `1` for an incoming request |
| Browser: chat | Sent a Persian message from the thread page; it rendered as a bubble; the partner's thread list and unread count came back as `1` through the API; the header badge changed to “Messages, 1 unread” without a reload |
| Browser: daily challenge | `/daily` loaded today's board; one click completed the win; the page showed “Solved · 25 XP” and the API stored the solve. The third card on Home leads there |
| Browser: chat push | Two tabs (one incognito) signed in as two friends; a message sent in one appeared in the open thread of the other within a second, with the toast “New message from Nova”, and the nav badge cleared when the thread marked it read. `/api/health` reported 2 inbox sockets |
| Browser: waiting room | Creating a private room now renders the waiting screen (it used to need a started game). The code, copy link, cancel and the friend invite list all show |
| Browser: room invite | From a waiting room, the Invite button for Nova posted `201` (`room_invites` row `pending`). In a second incognito session, `/notifications` listed the invite with the room code; Join accepted it (`accepted`) and opened `/online?room=…`, which joined the room and started the board against the host |
| Browser: report | In the online room the Report button opened the dialog; choosing Spam and sending showed “Report sent” and stored a `reports` row. The test row was deleted afterwards |
| Browser: replay | A real online 3×3 game (5 moves, X won) was played from two browser sessions. The profile history showed a Replay link, `/replay/36` listed all 5 moves and the room code, and stepping to move 5 showed X X X in row 1 with “won” |
| Browser: moderation | With `ADMIN_USERNAMES=arena_check_1`, the profile showed a Moderation link. A report from Nova appeared on `/admin/reports` (reason, details, reporter, target), “Mark actioned” moved it out of the Open queue into Actioned, and a signed-out session saw “Admins only”. Later “Ban player” on Kite's report showed the banned chip, login for Kite answered 403, “Unban player” brought login back to 200 |
| Browser: spectator | A third incognito session watched room `6XF9GG` by code. It showed “Watching”, both names, the right marks and turn, and the board updated live after both players moved (X at R1C1, O at the centre, “Move 2”). Cells were disabled, emotes and Report were hidden, and “Stop watching” returned to the lobby while the match went on to move 3 |
| Alembic baseline | `alembic upgrade head` on an empty SQLite file created 15 tables (14 app tables plus `alembic_version`); `alembic check` then reported no new upgrade operations |
| Browser: store | A new account earned 200 XP, opened `/store`: free looks showed Equip, locked ones showed their price and disabled buttons when too costly. Metallic (120 XP) unlocked with a toast and the balance fell to 80; Equip switched the local pieces and the server stored `piece_set: metallic` while XP stayed 200. A locked theme in Settings sent the user to the store; a free theme applied and synced |
| Browser: cup | Two fresh accounts: `Cups` → 2 players → create gave a 6-character code; the invite link filled the last seat and the bracket opened. Both pressed “I am ready”, both pages showed “Play now” and opened the cup room. X took the top row, O answered twice, X won: “Victory” on one page and “Defeat” on the other. Leaving the board returned the winner to `/tournament?code=…`, which showed “Cup champion · 150 XP bonus”. This runs as `e2e/smoke.e2e.ts` |
| Browser: Othello (offline) | `/play/ai?board=othello` drew the 8×8 board with the four opening discs and four legal-move dots. One move flipped the centre disc, the AI answered, the line read “Black 3 · White 3 · 58 empty · move 2” and the turn returned to the player. The console stayed empty |
| Browser: Othello (online) | Signed in as a guest and opened `/online`: choosing Othello and “Create private room” returned a 6-character room (`YGMEDX`), the waiting screen showed `Othello 8×8`, and the console stayed empty. The full two-seat match, captures, illegal-move errors and forfeit are covered by pytest |
| `cd apps/web && bun run build` (Othello) | Pass — typecheck clean, 47 tests, entry 120.3 kB gzip, total 180.8 kB gzip, all inside budget |
| Browser: Hint and Undo | On `/play/ai?board=othello`, Hint outlined the suggested cell (row 6, column 5). Playing it and letting the AI answer reached “move 2”; Undo returned the board to “Black 2 · White 2 · move 0”, the closed opening, with Undo disabled again. The console stayed empty |
| `cd backend && python -m pytest` | Pass — 88 tests, including server Othello rules, server Connect Four rules, two-socket Othello and Connect Four rooms, and result reports in history |
| `cd apps/web && bun run build` (Connect Four) | Pass — typecheck clean, 59 tests, entry 120.3 kB gzip, total 182.4 kB gzip, all inside budget |
| Browser: online room review | Two real guests opened one room from separate browser profiles. The host took X and the guest O, the guest joined from the invite link, and turns passed correctly through five moves to an X win. Both sides showed the result; a rematch from both seats restarted at move 0 with the marks swapped. The server stored one win and one loss, guests stayed unrated at 1000, both consoles were empty, and both tabs left the room cleanly |
| Browser: Ludo board redesign | The board is drawn as one SVG: wooden frame, four coloured bases with white inner trays, four pawn slots and a faint colour star, 52 white track cells, four safe-start stars, gradient home lanes, lane arrows and a four-triangle centre with a crown. The three pawn shapes were redrawn with gradients, rim highlights and a base shadow; track tokens are larger and finished pieces fan into their centre triangle. A four-player game started, a six lit only the four red base pawns, and tapping one moved it to the start (base 3/4). The Classic and Gem pawn styles both drew cleanly |
| Browser: Home after the change | Home showed only the five games left on Play (Classic 3×3 and Arena 4×4 were hidden in settings) plus Online, Daily and Cups, and no direct `/play/ai` card. A two-seat pass-and-play Ludo match named the seats “Red · Player 1” and “Yellow · Player 2”, with no “You” label |
| Browser: Play selector | Hid Classic 3×3 on `/games/manage` (subtitle went to 6 of 7) and moved Connect Four above Othello; `/games` then showed six cards in the new order with no Classic 3×3. The choices were stored in settings. `/games/connect4` linked to `/play/ai?board=connect4`, `/play/local?board=connect4` and `/online?board=connect4`; `/games/ludo` showed its two modes and a disabled Online card. Show all and Reset order put the seven games back |
| Ludo engine | `bun test`: 15 tests cover setup, base exit, exact home, capture, safe start, turn order, three sixes, ranking, no-move and AI choices; 74 web tests pass in total |
| Browser: Ludo | `/ludo` started a two-seat match (Red you, Yellow AI). A forced six lit the four red base pawns only; tapping one moved it out (base 3/4), kept the turn, and the AI roll and pass returned the turn to Red. Gem pawns and the Neon dice skin were stored in settings and drawn on the board |
| Browser: Games hub | `/games` showed six arena game cards with Play AI, 2 players and Online actions plus a Ludo card, eight theme swatches and nine piece sets. Choosing Classic applied `data-theme="classic"`, the header sound button set both sound and music to off (stored as `false`) and changed its label to “Turn sound on”, and Connect Four → Play AI opened `/play/ai?board=connect4`. The console stayed empty |
| Browser: Connect Four | `/play/ai?board=connect4` drew 42 cells in seven columns. Hint outlined the landing cell (row 6, column 4); the red disc fell, the AI dropped yellow above it, and the line read “Move 2 · Connect Four”. Disc colours were red `#e2413f` and yellow `#f4c430`. Undo returned the board to “Move 0”, and the console stayed empty |

### Fixed during browser verification

1. The AI's own move was rejected by the human-turn guard in `useLocalMatch`, so
   the AI never played. Human input and AI input now share an unguarded applier.
2. React duplicate-key warnings in the theme swatch strips (two theme tokens can
   share a colour); keys are now per swatch index.
3. React warned about mixing `border` with `borderColor` on board cells; cells now
   set width/style/colour separately.

## Deployment

Live at **https://tic-tac-toe.matinalinaghian.prod.page** on blitz.cloud's free
plan: one container from the root `Dockerfile` (Bun builds the site, uvicorn
serves the site and the API on one origin) and a Postgres 17 database the host
attaches as `DATABASE_URL`. `SECRET_KEY` is set in the app's Environment tab.
The app sleeps after 30 idle minutes and wakes on the next visit. See
`docs/DEPLOYMENT.md`.

Checked against the live site with curl: `/api/health` 200 JSON, `/` and `/play`
200 HTML, a built asset 200, an unknown `/api/...` path 404 JSON, registration
201 with a token, and `/ws/arena?token=...` answered `101 Switching
Protocols`.

## Not verified

- The live pages in a browser: this machine reaches only one of the four
  Cloudflare edge addresses of the zone, so Chromium failed TLS while curl got
  200. A two-player match on the live site was not played.
- Docker Compose / Dockerfiles locally (Docker not installed on this machine).
- npm/Node build path (Node is not installed; Bun was used throughout).
- Visual pass on every page at every breakpoint (landing checked in browser;
  other pages load but were not reviewed screen by screen).
- Audio output (engine runs; sound not listened to in this environment).

## Features complete

**Cups**
- Knockout brackets for 2, 4 or 8 players, seeded by join order, with a lobby,
  a live bracket and a champion
- Each cup match is a normal server-owned room: same board, same clock, same
  result recording and XP as any online game
- Both players press Ready to open their match room; going offline clears the
  ready flag; the room waits for a returning player
- Champion bonus: 150 XP. Finished cups stay for 30 minutes, then leave memory
- `/tournament` page: create, join by code or invite link, copy the link, watch
  the bracket fill, open your match, see the champion
The bracket lives in one process, so the API must run with `WEB_CONCURRENCY=1`.

**Game**
- 3×3, 4×4, 5×5, Ultimate Tic-Tac-Toe, Othello 8×8, Connect Four 7×6
- Connect Four: a move is a column, the disc falls to the lowest empty cell,
  four in a row wins, full columns are refused, and the winning line glows
- Othello: captures in all eight directions, forced pass when a side has no
  move, end by disc count, discs drawn with the chosen piece set and theme
- Othello online: private rooms, quick match, cups, spectators, rematch and
  server-recorded history and replays, all through the existing arena socket
- Othello polish: flip sound, pass marker, disc counts in replays, and AI hints
  that match the disc game instead of the 3×3 text
- Solo arena: a Hint button highlights the AI's best move for the current
  position on every board, and Undo takes back the last move (and the AI reply)
  while the game is still running
- The result panel shows the final Othello disc totals
- Othello uses its standard look: black and white discs on a wooden brown
  board, independent of the page theme
- `/games` hub: every board (3×3, 4×4, 5×5, Ultimate, Othello, Connect Four)
  with Play AI, 2 players and Online actions, plus live theme, piece and sound
  controls on the same page
- The header has one sound button that mutes or restores all effects and music
- Online and game links carry the chosen board in `?board=`, so a game opens
  with that board already selected
- Play screen `/games` shows only the games the player turned on, in their
  saved order. `/games/manage` lists every game with a show/hide button and
  up/down arrows; the choice and order live in settings (`hiddenGames`,
  `gameOrder`)
- Home now builds its game cards from the same selected list and order as
  Play, so a hidden game is hidden there too. Generic Play AI / Same device
  cards were removed from Home
- Ludo results now go to local progress: +50 XP for a win, +10 for a loss,
  with the move count, mode and opponent in the match history. Pass and play
  labels every seat as Player 1, 2, 3 or 4 instead of calling every seat “You”
- The game page links to Theme & pieces as well as Choose games
- Each game has its own page at `/games/:id`: Play the AI, Two players and
  Online live inside that game. Ludo's Online card is disabled until rooms exist
- Ludo at `/ludo`: 2–4 seats, human vs AI or pass and play, dice roll with a six
  to leave base, captures, safe start squares, exact roll to enter home, extra
  turn on a six/capture/home and the three-six penalty. Pawn shapes and dice
  skins are saved in settings. Online rooms are not built yet
- Local two-player and AI play, four difficulties, unbeatable hard/expert on 3×3
- Turn clock with forfeit, restart, rematch rotation
- Server-authoritative online rooms, invite codes, invite links, quick match,
  rematch, emotes, presence, reconnect grace, forfeit on abandonment
- Spectator mode: watch a waiting or live room by code over `WATCH_ROOM`,
  read-only live snapshots, 25 watchers per room, leaving never forfeits

**Accounts**
- Register, login, JWT sessions, bcrypt, guest accounts, guest → permanent
- Settings sync (theme, pieces), public profiles, history
- Friends: player search, requests, accept/decline/cancel, remove, block/unblock,
  live online status, incoming-request badge in the navigation
- Direct messages: thread list, history, send, unread counts and mark-read,
  friends-only access, block closes the chat, 20 messages per minute
- `/ws/social`: per-user push socket for chat messages, friend requests and room
  invites; the client keeps it open while signed in, and the thread/badge
  refresh is a slow backstop instead of the delivery path
- Notifications centre (`/notifications`): room invites, unread messages and
  friend requests on one page, with accept/decline/join and a nav bell badge
- Room invites: invite a friend from your waiting room, 10-minute expiry, a
  pending invite per pair and room, accept to join the room over the arena socket
- Reports: report a player from a chat thread or an online match, reason plus
  optional details, three per reporter per day, stored for review
- Moderation queue (`/admin/reports`): admins named in `ADMIN_USERNAMES` list
  reports by state, read details and mark them reviewed, actioned, dismissed or
  open again; everyone else gets 403 and the page shows “Admins only”
- Ban and unban from a report: `users.is_banned` blocks login, every token
  request and the arena/social sockets at once; unban lifts it without a
  password change (Alembic revision `c3409b6d1f52`)

**Progression**
- XP and levels, 9 achievements with server-side rewards, Elo rating
- Alembic baseline migration with async env, settings-driven URL and SQLite
  batch mode; `alembic check` is clean
- All-time, weekly, monthly leaderboards
- Daily challenge: one generated 3×3 puzzle per UTC day, solved against a hard
  defence, replayed and rewarded by the server, one claim per account per day
- Replay: `GET /api/games/{id}/replay` for the two players of an online match
  (private, 404 otherwise), and a `/replay/:id` page with step, play, a slider
  and a clickable move list; the profile history links to it
- Store: server catalogue of 8 themes and 9 piece sets, XP balance separate from
  progress, per-account ownership (`user_items`), unlock and equip endpoints,
  locked looks rejected in settings, older accounts keep their current look

**Presentation**
- 8 themes, 9 piece sets + custom symbols, independent rival look
- Mark placement, turn glow, win-line drawing, victory/defeat/draw overlays,
  particles, XP count-up, page transitions
- Synthesised SFX + ambient music, separate volumes, mute
- Reduced motion (switch + OS preference), responsive nav, keyboard-accessible
  board, empty and error states, toasts

## Features not started

Native Android app, push notifications, password reset by email, Docker
verification.

These are not exposed as fake buttons anywhere in the UI.

## Known issues

1. Moderation has ban and unban but no mute or audit trail; admins are a static
   env list, not a database role.
2. Rooms, the matchmaking queue and presence live in API process memory — single
   worker only.
2. `init_db()` still uses `create_all`; Alembic has a baseline and is the
   authority for real data (`alembic stamp head` marks an existing database).
3. No route-level code splitting; one 139 kB gzip chunk.
4. Weekly/monthly leaderboards aggregate in Python over recent games.
5. AI runs on the main thread (bounded by a node budget on large boards).
6. `.env` is not auto-created; copy `.env.example` (defaults work without it).
7. Chat is pushed over `/ws/social`, but the thread and badge still keep a slow
   refresh (20 s and 10 s) in case the socket drops. The socket registry is per
   process, like rooms.
8. The daily puzzle is stored on first request, so the first player of the day
   waits for generation (a few hundred milliseconds). The solver only checks the
   submitted line, not every possible defence, and the XP reward is flat per
   puzzle.
9. Room invites expire in 10 minutes and are dropped once the room closes.
10. The waiting-room invite list is loaded with the friends list; a friend who
    goes offline can still be invited and will see it in their notification
    centre when they return.
11. A spectator who loses the socket shows the last board it got and does not
    rejoin the room automatically; the page must reload to watch again.
11. Replays are for online matches only, because offline and AI results store a
    move count without moves. A forfeit replay shows the final board and winner
    but no explicit forfeit note.
12. Store prices live in `backend/app/store.py` and must match frontend ids in
    `themes.ts` and `pieces.tsx`; there is no admin editor yet. The first store
    request grants the account's current look for free (migration path).
13. Cup brackets are process memory only: a restart loses open cups, and a cup
    whose host never returns stays open until everyone leaves. There is no
    spectator view for a cup and no seeding by rating.

## Next steps

1. Keep the live deploy current: push, then **Build the newest code** in
   blitz.cloud. Turn on auto deploy by connecting the GitHub account there.
2. Move rooms and cups to Redis for multi-worker deployment.
3. Android client on the same API contract.
4. A mute action and an audit trail for moderation; admins come from an env list.
5. Cup improvements: spectators for a cup match, seeding by rating, and a
   timeout when a cup match never starts.
