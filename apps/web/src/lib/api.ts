/** Typed client for the TicTac Arena API. */

const BASE = (import.meta.env.VITE_API_URL as string | undefined) ?? '';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export interface User {
  id: number;
  username: string;
  display_name: string;
  email?: string | null;
  rating: number;
  xp: number;
  level: number;
  wins: number;
  losses: number;
  draws: number;
  total_games: number;
  win_rate: number;
  streak: number;
  best_streak: number;
  is_guest: boolean;
  theme: string;
  piece_set: string;
  opponent_piece_set: string;
  extra_settings?: Record<string, unknown>;
  is_admin?: boolean;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface HistoryItem {
  id: number;
  mode: string;
  board_type: string;
  difficulty: string | null;
  outcome: 'win' | 'loss' | 'draw';
  opponent: string;
  move_count: number;
  xp: number;
  rating_delta: number;
  finished_at: string;
}

export interface LeaderboardRow {
  rank: number;
  username: string;
  display_name: string;
  rating: number;
  level: number;
  wins: number;
  losses: number;
  draws: number;
  points: number;
}

export interface AchievementRow {
  id: string;
  name: string;
  description: string;
  xp_reward: number;
  icon: string;
  unlocked: boolean;
  unlocked_at: string | null;
}

export interface ResultReport {
  xp_awarded: number;
  xp_total: number;
  level: number;
  unlocked: string[];
}

export type Relationship = 'none' | 'friend' | 'pending_in' | 'pending_out' | 'blocked' | 'self';

export interface Person {
  id: number;
  username: string;
  display_name: string;
  rating: number;
  level: number;
  online: boolean;
  relationship: Relationship;
  win_rate: number;
  last_seen_at: string | null;
}

export interface FriendRequestItem {
  id: number;
  direction: 'incoming' | 'outgoing';
  person: Person;
  created_at: string;
}

export interface FriendRequests {
  incoming: FriendRequestItem[];
  outgoing: FriendRequestItem[];
}

export interface FriendSummary {
  friends: number;
  incoming: number;
  outgoing: number;
  unread: number;
  invites: number;
}

export interface RoomInvite {
  id: number;
  code: string;
  board_type: string;
  person: Person;
  created_at: string;
}

export interface RoomInvites {
  incoming: RoomInvite[];
  outgoing: RoomInvite[];
}

export type ReportReason = 'harassment' | 'cheating' | 'spam' | 'offensive_name' | 'other';

export interface ReportReceipt {
  id: number;
  reason: string;
  status: string;
  created_at: string;
}

export type ReportStatus = 'open' | 'reviewed' | 'actioned' | 'dismissed';

export interface ModerationReport {
  id: number;
  reason: string;
  details: string | null;
  status: string;
  created_at: string;
  reporter: { username: string; display_name: string };
  target: { username: string; display_name: string };
  target_banned: boolean;
}

export interface ChatMessage {
  id: number;
  body: string;
  from_me: boolean;
  created_at: string;
  read_at: string | null;
}

export interface ChatHistory {
  person: Person;
  messages: ChatMessage[];
  can_reply: boolean;
}

export interface ChatThread {
  person: Person;
  last_body: string;
  last_at: string;
  unread: number;
}

export interface ReplaySeat {
  username: string;
  display_name: string;
}

export interface ReplayMove {
  mark: 'X' | 'O';
  index: number | null;
  board: number | null;
  cell: number;
}

export interface ReplayData {
  id: number;
  board_type: 'classic3' | 'classic4' | 'classic5' | 'ultimate' | 'othello' | 'connect4';
  room_code: string | null;
  finished_at: string;
  starter: 'X' | 'O';
  you: 'X' | 'O' | null;
  x: ReplaySeat | null;
  o: ReplaySeat | null;
  moves: ReplayMove[];
  status: 'won' | 'draw';
  winner: 'X' | 'O' | null;
}

export interface StoreItem {
  kind: 'theme' | 'piece';
  id: string;
  name: string;
  hint: string;
  price: number;
  owned: boolean;
  equipped: boolean;
}

export interface StoreCatalog {
  xp: number;
  xp_available: number;
  items: StoreItem[];
}

export interface DailyPuzzle {
  day: string;
  board: Array<'X' | 'O' | null>;
  turn: 'X' | 'O';
  win_in: number;
  xp_reward: number;
  solved: boolean;
  solved_at: string | null;
}

function detailOf(payload: unknown): string {
  if (typeof payload === 'object' && payload !== null && 'detail' in payload) {
    const detail = (payload as { detail: unknown }).detail;
    if (typeof detail === 'string') return detail;
    if (Array.isArray(detail)) {
      return detail
        .map((item) => {
          if (typeof item === 'object' && item && 'msg' in item) {
            return String((item as { msg: unknown }).msg).replace(/^Value error, /, '');
          }
          return String(item);
        })
        .join(' ');
    }
  }
  return 'Something went wrong. Please try again.';
}

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; token?: string | null; signal?: AbortSignal } = {},
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  let response: Response;
  try {
    response = await fetch(`${BASE}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiError('Cannot reach the server. Check your connection.', 0);
  }

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  const payload = text ? (JSON.parse(text) as unknown) : null;
  if (!response.ok) throw new ApiError(detailOf(payload), response.status);
  return payload as T;
}

export const api = {
  health: () => request<{ status: string }>('/api/health'),

  register: (body: {
    username: string;
    password: string;
    email?: string | null;
    display_name?: string;
  }) => request<AuthResponse>('/api/auth/register', { method: 'POST', body }),

  login: (body: { identifier: string; password: string }) =>
    request<AuthResponse>('/api/auth/login', { method: 'POST', body }),

  guest: (body: { display_name?: string } = {}) =>
    request<AuthResponse>('/api/auth/guest', { method: 'POST', body }),

  convert: (
    body: { username: string; password: string; email?: string | null },
    token: string,
  ) => request<AuthResponse>('/api/auth/convert', { method: 'POST', body, token }),

  me: (token: string) => request<User>('/api/auth/me', { token }),

  /** Fresh token for the same account, so a visit keeps the session alive. */
  renew: (token: string) => request<AuthResponse>('/api/auth/renew', { method: 'POST', token }),

  updateSettings: (
    body: {
      display_name?: string;
      theme?: string;
      piece_set?: string;
      opponent_piece_set?: string;
      extra_settings?: Record<string, unknown>;
    },
    token: string,
  ) => request<User>('/api/users/me/settings', { method: 'PATCH', body, token }),

  history: (token: string, limit = 30) =>
    request<HistoryItem[]>(`/api/users/me/history?limit=${limit}`, { token }),

  profile: (username: string) => request<User>(`/api/users/${encodeURIComponent(username)}`),

  leaderboard: (period: 'all' | 'weekly' | 'monthly') =>
    request<LeaderboardRow[]>(`/api/leaderboard?period=${period}&limit=50`),

  achievements: (token: string) =>
    request<{ achievements: AchievementRow[]; unlocked_count: number; total_count: number }>(
      '/api/achievements',
      { token },
    ),

  reportResult: (
    body: {
      board_type: 'classic3' | 'classic4' | 'classic5' | 'ultimate' | 'othello' | 'connect4';
      mode: 'ai' | 'local';
      result: 'win' | 'loss' | 'draw';
      move_count: number;
      difficulty?: string;
    },
    token: string,
  ) => request<ResultReport>('/api/games/result', { method: 'POST', body, token }),

  searchPeople: (q: string, token: string) =>
    request<{ people: Person[] }>(`/api/users/search?q=${encodeURIComponent(q)}`, { token }),

  friends: (token: string) => request<{ people: Person[] }>('/api/friends', { token }),

  friendRequests: (token: string) => request<FriendRequests>('/api/friends/requests', { token }),

  friendSummary: (token: string) => request<FriendSummary>('/api/friends/summary', { token }),

  sendFriendRequest: (username: string, token: string) =>
    request<FriendRequestItem>('/api/friends/requests', {
      method: 'POST',
      body: { username },
      token,
    }),

  acceptFriendRequest: (id: number, token: string) =>
    request<Person>(`/api/friends/requests/${id}/accept`, { method: 'POST', token }),

  declineFriendRequest: (id: number, token: string) =>
    request<void>(`/api/friends/requests/${id}/decline`, { method: 'POST', token }),

  cancelFriendRequest: (id: number, token: string) =>
    request<void>(`/api/friends/requests/${id}`, { method: 'DELETE', token }),

  removeFriend: (username: string, token: string) =>
    request<void>(`/api/friends/${encodeURIComponent(username)}`, { method: 'DELETE', token }),

  blockUser: (username: string, token: string) =>
    request<Person>('/api/friends/block', { method: 'POST', body: { username }, token }),

  unblockUser: (username: string, token: string) =>
    request<void>(`/api/friends/block/${encodeURIComponent(username)}`, {
      method: 'DELETE',
      token,
    }),

  chatThreads: (token: string) => request<{ threads: ChatThread[] }>('/api/chat/threads', { token }),

  chatHistory: (username: string, token: string) =>
    request<ChatHistory>(`/api/chat/${encodeURIComponent(username)}`, { token }),

  sendMessage: (username: string, body: string, token: string) =>
    request<ChatMessage>(`/api/chat/${encodeURIComponent(username)}`, {
      method: 'POST',
      body: { body },
      token,
    }),

  markChatRead: (username: string, token: string) =>
    request<void>(`/api/chat/${encodeURIComponent(username)}/read`, { method: 'POST', token }),

  roomInvites: (token: string) => request<RoomInvites>('/api/arena/invites', { token }),

  sendRoomInvite: (username: string, code: string, token: string) =>
    request<RoomInvite>('/api/arena/invites', {
      method: 'POST',
      body: { username, code },
      token,
    }),

  acceptRoomInvite: (id: number, token: string) =>
    request<{ code: string }>(`/api/arena/invites/${id}/accept`, { method: 'POST', token }),

  declineRoomInvite: (id: number, token: string) =>
    request<void>(`/api/arena/invites/${id}/decline`, { method: 'POST', token }),

  cancelRoomInvite: (id: number, token: string) =>
    request<void>(`/api/arena/invites/${id}`, { method: 'DELETE', token }),

  reportPlayer: (
    username: string,
    reason: ReportReason,
    details: string,
    token: string,
  ) =>
    request<ReportReceipt>('/api/reports', {
      method: 'POST',
      body: { username, reason, details: details.trim() || null },
      token,
    }),

  moderationReports: (state: string, token: string) =>
    request<ModerationReport[]>(`/api/reports?state=${encodeURIComponent(state)}`, { token }),

  reviewReport: (id: number, status: ReportStatus, token: string) =>
    request<ReportReceipt>(`/api/reports/${id}`, {
      method: 'PATCH',
      body: { status },
      token,
    }),

  banReportTarget: (id: number, token: string) =>
    request<ReportReceipt>(`/api/reports/${id}/ban`, { method: 'POST', token }),

  unbanReportTarget: (id: number, token: string) =>
    request<ReportReceipt>(`/api/reports/${id}/unban`, { method: 'POST', token }),

  replay: (id: number, token: string) => request<ReplayData>(`/api/games/${id}/replay`, { token }),

  store: (token: string) => request<StoreCatalog>('/api/store', { token }),

  unlockStoreItem: (kind: 'theme' | 'piece', id: string, token: string) =>
    request<StoreCatalog>(`/api/store/${kind}/${encodeURIComponent(id)}/unlock`, {
      method: 'POST',
      token,
    }),

  equipStoreItem: (kind: 'theme' | 'piece', id: string, token: string) =>
    request<StoreCatalog>(`/api/store/${kind}/${encodeURIComponent(id)}/equip`, {
      method: 'POST',
      token,
    }),

  daily: (token: string) => request<DailyPuzzle>('/api/daily', { token }),

  solveDaily: (moves: number[], token: string) =>
    request<ResultReport>('/api/daily/solve', { method: 'POST', body: { moves }, token }),
};
