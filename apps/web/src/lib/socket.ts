/** WebSocket client for the realtime arena, with reconnect and heartbeats. */

export type BoardType =
  | 'classic3'
  | 'classic4'
  | 'classic5'
  | 'ultimate'
  | 'othello'
  | 'connect4';
export type Status = 'waiting' | 'playing' | 'finished';

export interface RoomPlayer {
  slot: 'host' | 'guest';
  username: string;
  display_name: string;
  rating: number;
  mark: 'X' | 'O';
  connected: boolean;
  rematch: boolean;
}

export interface ClassicState {
  kind: 'classic';
  board_type: BoardType;
  size: number;
  win_length: number;
  board: (('X' | 'O') | null)[];
  turn: 'X' | 'O';
  moves: number;
  result: {
    status: 'playing' | 'won' | 'draw';
    winner: 'X' | 'O' | null;
    line: number[] | null;
  };
}

export interface UltimateStateWire {
  kind: 'ultimate';
  board_type: 'ultimate';
  boards: (('X' | 'O') | null)[][];
  subs: ('X' | 'O' | 'draw' | 'playing')[];
  active: number | null;
  turn: 'X' | 'O';
  moves: number;
  last?: { board: number; cell: number };
  result: {
    status: 'playing' | 'won' | 'draw';
    winner: 'X' | 'O' | null;
    line: number[] | null;
    boards_line: number[] | null;
    forfeit?: boolean;
  };
}

export interface OthelloStateWire {
  kind: 'othello';
  board_type: 'othello';
  size: 8;
  board: (('X' | 'O') | null)[];
  turn: 'X' | 'O';
  moves: number;
  passed?: boolean;
  last?: { index: number };
  result: {
    status: 'playing' | 'won' | 'draw';
    winner: 'X' | 'O' | null;
    line: number[] | null;
    forfeit?: boolean;
  };
}

export interface Connect4StateWire {
  kind: 'connect4';
  board_type: 'connect4';
  board: (('X' | 'O') | null)[];
  turn: 'X' | 'O';
  moves: number;
  last?: { index: number };
  result: {
    status: 'playing' | 'won' | 'draw';
    winner: 'X' | 'O' | null;
    line: number[] | null;
    forfeit?: boolean;
  };
}

export type ServerState =
  | ClassicState
  | UltimateStateWire
  | OthelloStateWire
  | Connect4StateWire;

export interface RoomSnapshot {
  type: 'ROOM';
  code: string;
  board_type: BoardType;
  status: Status;
  state: ServerState | null;
  you: { mark: 'X' | 'O' | null; slot: 'host' | 'guest' | 'spectator' };
  players: RoomPlayer[];
  tournament: string | null;
}

export interface CupSlot {
  id: number;
  name: string;
}

export interface CupMatch {
  round: number;
  index: number;
  a: CupSlot | null;
  b: CupSlot | null;
  winner: CupSlot | null;
  room: string | null;
  ready: number[];
}

export interface CupMember {
  id: number;
  username: string;
  display_name: string;
  rating: number;
  online: boolean;
}

export interface CupSnapshot {
  type: 'TOURNAMENT';
  code: string;
  board: BoardType;
  size: number;
  status: 'open' | 'playing' | 'finished';
  host: string;
  host_id: number;
  you: number;
  members: CupMember[];
  rounds: CupMatch[][];
  champion: CupSlot | null;
  your_match: {
    round: number;
    index: number;
    room: string | null;
    ready: number[];
    opponent: { id: number; display_name: string; online: boolean } | null;
  } | null;
}

export type ServerMessage =
  | { type: 'WELCOME'; player: { username: string; display_name: string; rating: number; is_guest: boolean } }
  | RoomSnapshot
  | { type: 'QUEUED'; board: BoardType }
  | { type: 'QUEUE_CANCELLED' }
  | { type: 'GAME_START'; code: string }
  | { type: 'ERROR'; code: string; message: string }
  | { type: 'EMOTE'; emoji: string; from: string }
  | { type: 'ROOM_CLOSED' }
  | { type: 'RIVAL_BACK'; name: string }
  | { type: 'RIVAL_OFFLINE'; name: string }
  | CupSnapshot
  | { type: 'TOURNAMENT_CLOSED'; code: string; reason: string }
  | { type: 'PONG'; t: number };

export type ClientMessage =
  | { type: 'CREATE_ROOM'; board: BoardType; starter?: 'host' | 'guest' | 'random' }
  | { type: 'JOIN_ROOM'; code: string }
  | { type: 'WATCH_ROOM'; code: string }
  | { type: 'QUICK_MATCH'; board: BoardType }
  | { type: 'CANCEL_QUEUE' }
  | { type: 'MAKE_MOVE'; index?: number; board?: number; cell?: number }
  | { type: 'REMATCH' }
  | { type: 'LEAVE_ROOM' }
  | { type: 'EMOTE'; emoji: string }
  | { type: 'CREATE_TOURNAMENT'; board: BoardType; size: number }
  | { type: 'JOIN_TOURNAMENT'; code: string }
  | { type: 'LEAVE_TOURNAMENT' }
  | { type: 'TOURNAMENT_READY' }
  | { type: 'PING' };

type Listener = (message: ServerMessage) => void;
type StateListener = (state: SocketState) => void;

export type SocketState = 'idle' | 'connecting' | 'open' | 'closed';

function socketUrl(token: string): string {
  const configured = import.meta.env.VITE_WS_URL as string | undefined;
  if (configured) return `${configured.replace(/\/$/, '')}/ws/arena?token=${encodeURIComponent(token)}`;
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws/arena?token=${encodeURIComponent(token)}`;
}

export class ArenaSocket {
  private ws: WebSocket | null = null;
  private listeners = new Set<Listener>();
  private stateListeners = new Set<StateListener>();
  private attempts = 0;
  private heartbeat: number | null = null;
  private reconnectTimer: number | null = null;
  private closedByUser = false;
  private queue: ClientMessage[] = [];

  constructor(private token: string) {}

  get state(): SocketState {
    if (!this.ws) return 'idle';
    if (this.ws.readyState === WebSocket.OPEN) return 'open';
    if (this.ws.readyState === WebSocket.CONNECTING) return 'connecting';
    return 'closed';
  }

  connect(): void {
    this.closedByUser = false;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.emitState('connecting');
    const ws = new WebSocket(socketUrl(this.token));
    this.ws = ws;

    ws.onopen = () => {
      this.attempts = 0;
      this.emitState('open');
      this.heartbeat = window.setInterval(() => this.send({ type: 'PING' }), 20_000);
      for (const message of this.queue.splice(0)) ws.send(JSON.stringify(message));
    };

    ws.onmessage = (event) => {
      let parsed: ServerMessage;
      try {
        parsed = JSON.parse(String(event.data)) as ServerMessage;
      } catch {
        return;
      }
      for (const listener of this.listeners) listener(parsed);
    };

    ws.onclose = () => {
      if (this.heartbeat) window.clearInterval(this.heartbeat);
      this.heartbeat = null;
      this.emitState('closed');
      if (this.closedByUser) return;
      const delay = Math.min(8000, 600 * 2 ** this.attempts);
      this.attempts += 1;
      this.reconnectTimer = window.setTimeout(() => this.connect(), delay);
    };

    ws.onerror = () => {
      ws.close();
    };
  }

  send(message: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    } else {
      this.queue.push(message);
      if (this.queue.length > 12) this.queue.shift();
    }
  }

  on(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  onState(listener: StateListener): () => void {
    this.stateListeners.add(listener);
    listener(this.state);
    return () => this.stateListeners.delete(listener);
  }

  private emitState(state: SocketState): void {
    for (const listener of this.stateListeners) listener(state);
  }

  close(): void {
    this.closedByUser = true;
    if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
    if (this.heartbeat) window.clearInterval(this.heartbeat);
    this.ws?.close();
    this.ws = null;
    this.emitState('idle');
  }
}
