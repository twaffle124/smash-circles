import type { InputFrame } from '../../game-core/types';
import type {
  ClientMessage,
  PlayerSlot,
  ServerMessage,
} from '../../../server/protocol';

export type ConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting';

export interface TransportCallbacks {
  onStatusChange?: (status: ConnectionStatus) => void;
  onMessage?: (msg: ServerMessage) => void;
  onRttChange?: (rttMs: number) => void;
}

const DEFAULT_WS_URL =
  (import.meta.env.VITE_WS_URL as string | undefined) || 'ws://localhost:8787';

export class OnlineTransport {
  private ws: WebSocket | null = null;
  private baseUrl: string;
  private url: string;
  private isPartyServer: boolean;
  private status: ConnectionStatus = 'disconnected';
  private callbacks: TransportCallbacks = {};
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private manualClose = false;
  private reconnectAttempts = 0;
  private pendingQueue: ClientMessage[] = [];
  private rttMs: number | null = null;

  constructor(url = DEFAULT_WS_URL) {
    this.baseUrl = url.replace(/\/+$/, '');
    this.url = this.baseUrl;
    this.isPartyServer = this.baseUrl.includes('workers.dev') || this.baseUrl.includes('/parties/');
  }

  setCallbacks(callbacks: TransportCallbacks): void {
    this.callbacks = callbacks;
  }

  getStatus(): ConnectionStatus {
    return this.status;
  }

  getRtt(): number | null {
    return this.rttMs;
  }

  connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.manualClose = false;
    this.setStatus(this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting');

    const ws = new WebSocket(this.url);
    this.ws = ws;

    ws.onopen = () => {
      this.reconnectAttempts = 0;
      this.setStatus('connected');
      this.startPing();
      // 대기열에 쌓인 요청 전송
      for (const msg of this.pendingQueue) {
        this.sendRaw(msg);
      }
      this.pendingQueue.length = 0;
    };

    ws.onmessage = (ev) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(String(ev.data)) as ServerMessage;
      } catch {
        return;
      }
      if (msg.type === 'pong') {
        const rtt = Math.max(0, Math.round(performance.now() - msg.sentAt));
        this.rttMs = rtt;
        this.callbacks.onRttChange?.(rtt);
        return;
      }
      this.callbacks.onMessage?.(msg);
    };

    ws.onclose = (ev) => {
      this.stopPing();
      this.ws = null;
      if (this.manualClose || ev.code === 1008 || ev.code === 1000) {
        this.setStatus('disconnected');
        return;
      }
      this.scheduleReconnect();
    };

    ws.onerror = () => {
      // onclose에서 재접속 처리
    };
  }

  disconnect(): void {
    this.manualClose = true;
    this.stopPing();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.pendingQueue.length = 0;
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.setStatus('disconnected');
  }

  createRoom(): void {
    if (this.isPartyServer) {
      const code = String(Math.floor(1000 + Math.random() * 9000));
      this.reconnectWithRoom(code);
      return;
    }
    this.send({ type: 'create_room' });
  }

  joinRoom(code: string): void {
    if (this.isPartyServer) {
      const clean = code.replace(/\D/g, '').slice(0, 4);
      if (clean.length !== 4) {
        this.callbacks.onMessage?.({
          type: 'room_error',
          code: 'INVALID_CODE',
          message: '방 코드는 4자리 숫자여야 합니다.',
        });
        return;
      }
      this.reconnectWithRoom(clean);
      return;
    }
    this.send({ type: 'join_room', code });
  }

  private reconnectWithRoom(code: string): void {
    if (this.ws) {
      this.manualClose = true;
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.url = `${this.baseUrl}/parties/smash-room/${code}`;
    this.manualClose = false;
    this.connect();
  }

  setReady(ready: boolean): void {
    this.send({ type: 'set_ready', ready });
  }

  setName(name: string): void {
    this.send({ type: 'set_name', name });
  }

  addAi(slot?: PlayerSlot): void {
    this.send({ type: 'add_ai', slot });
  }

  removeAi(slot?: PlayerSlot): void {
    this.send({ type: 'remove_ai', slot });
  }

  sendInput(seq: number, input: InputFrame): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.sendRaw({ type: 'input', seq, input });
    }
  }

  requestRematch(): void {
    this.send({ type: 'rematch' });
  }

  leaveRoom(): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.sendRaw({ type: 'leave_room' });
    }
  }

  private send(msg: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.sendRaw(msg);
    } else {
      this.pendingQueue.push(msg);
      this.connect();
    }
  }

  private sendRaw(msg: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  private startPing(): void {
    this.stopPing();
    const sendPing = () => {
      if (this.ws?.readyState === WebSocket.OPEN) {
        this.sendRaw({ type: 'ping', sentAt: performance.now() });
      }
    };
    sendPing();
    this.pingTimer = setInterval(sendPing, 2000);
  }

  private stopPing(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;
    this.reconnectAttempts += 1;
    this.setStatus('reconnecting');
    const delay = Math.min(4000, 700 * this.reconnectAttempts);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.manualClose) {
        this.connect();
      }
    }, delay);
  }

  private setStatus(next: ConnectionStatus): void {
    if (this.status === next) return;
    this.status = next;
    this.callbacks.onStatusChange?.(next);
  }
}
