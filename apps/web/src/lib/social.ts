/** Socket for server-pushed chat messages and friend requests. */

import type { Person } from './api';

export interface SocialMessage {
  id: number;
  body: string;
  created_at: string;
  from: { username: string; display_name: string };
}

export interface SocialInvite {
  id: number;
  code: string;
  board_type: string;
  created_at: string;
  from: { username: string; display_name: string };
}

export type SocialEvent =
  | { type: 'message'; message: SocialMessage }
  | { type: 'friend_request'; request: { id: number; created_at: string; person: Person } }
  | { type: 'room_invite'; invite: SocialInvite }
  | { type: 'pong' };

type Listener = (event: SocialEvent) => void;

function socketUrl(token: string): string {
  const configured = import.meta.env.VITE_WS_URL as string | undefined;
  if (configured) return `${configured.replace(/\/$/, '')}/ws/social?token=${encodeURIComponent(token)}`;
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws/social?token=${encodeURIComponent(token)}`;
}

class SocialSocket {
  private ws: WebSocket | null = null;
  private attempts = 0;
  private heartbeat: number | null = null;
  private reconnectTimer: number | null = null;
  private closedByUser = false;

  constructor(
    private token: string,
    private onEvent: Listener,
  ) {}

  connect(): void {
    this.closedByUser = false;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const ws = new WebSocket(socketUrl(this.token));
    this.ws = ws;

    ws.onopen = () => {
      this.attempts = 0;
      this.heartbeat = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'PING' }));
      }, 25_000);
    };

    ws.onmessage = (event) => {
      let parsed: SocialEvent;
      try {
        parsed = JSON.parse(String(event.data)) as SocialEvent;
      } catch {
        return;
      }
      this.onEvent(parsed);
    };

    ws.onclose = () => {
      if (this.heartbeat) window.clearInterval(this.heartbeat);
      this.heartbeat = null;
      if (this.closedByUser) return;
      const delay = Math.min(10_000, 700 * 2 ** this.attempts);
      this.attempts += 1;
      this.reconnectTimer = window.setTimeout(() => this.connect(), delay);
    };

    ws.onerror = () => ws.close();
  }

  close(): void {
    this.closedByUser = true;
    if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
    if (this.heartbeat) window.clearInterval(this.heartbeat);
    this.ws?.close();
    this.ws = null;
  }
}

const listeners = new Set<Listener>();
let current: SocialSocket | null = null;
let currentToken: string | null = null;

/** Open (or reuse) the socket for a token. Call again after a token change. */
export function ensureSocial(token: string): void {
  if (current && currentToken === token) return;
  current?.close();
  currentToken = token;
  current = new SocialSocket(token, (event) => {
    for (const listener of listeners) listener(event);
  });
  current.connect();
}

export function stopSocial(): void {
  current?.close();
  current = null;
  currentToken = null;
}

/** Listen for events. Returns an unsubscribe function. */
export function subscribeSocial(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
