import type { WebSocket } from 'ws';
import type { GameEvent, GameState, InputFrame } from '../src/game-core/types';
import { FIXED_DT } from '../src/game-core/constants';
import { createInitialState } from '../src/game-core/init';
import { stepGame } from '../src/game-core/step';
import type {
  LobbyState,
  PlayerSlot,
  RoomStatus,
  ServerMessage,
} from './protocol';

interface ConnectedClient {
  id: string;
  slot: PlayerSlot;
  ws: WebSocket;
  ready: boolean;
  rematchWanted: boolean;
  latestInput: InputFrame;
  jumpPressedQueued: boolean;
  lastSeq: number;
}

const EMPTY_INPUT: InputFrame = {
  tick: 0,
  moveX: 0,
  jump: false,
  jumpPressed: false,
  dropDown: false,
  attack: false,
  useItem: false,
};

/**
 * 방장 없는 중앙 권위 1v1 게임 룸.
 * 60Hz 고정 타임스텝으로 src/game-core/step.ts를 직접 구동합니다.
 */
export class SmashRoom {
  readonly code: string;
  private clients = new Map<PlayerSlot, ConnectedClient>();
  private status: RoomStatus = 'waiting';
  private countdown: number | null = null;
  private countdownTimer: ReturnType<typeof setInterval> | null = null;
  private simTimer: ReturnType<typeof setInterval> | null = null;
  private state: GameState | null = null;
  private pendingEvents: GameEvent[] = [];
  private ticksSinceBroadcast = 0;
  private onEmpty: (code: string) => void;

  constructor(code: string, onEmpty: (code: string) => void) {
    this.code = code;
    this.onEmpty = onEmpty;
  }

  get playerCount(): number {
    return this.clients.size;
  }

  isFull(): boolean {
    return this.clients.size >= 2;
  }

  join(clientId: string, ws: WebSocket): PlayerSlot | null {
    const slot: PlayerSlot | null = !this.clients.has('p1')
      ? 'p1'
      : !this.clients.has('p2')
        ? 'p2'
        : null;

    if (!slot) return null;

    const client: ConnectedClient = {
      id: clientId,
      slot,
      ws,
      ready: false,
      rematchWanted: false,
      latestInput: { ...EMPTY_INPUT },
      jumpPressedQueued: false,
      lastSeq: 0,
    };
    this.clients.set(slot, client);

    // 이전 상대 이탈 상태였다면 다시 대기 상태로 복귀
    if (this.status === 'opponent_left') {
      this.status = 'waiting';
      this.state = null;
    }

    this.send(ws, {
      type: 'room_joined',
      code: this.code,
      slot,
      lobby: this.getLobbyState(),
    });
    this.broadcast({ type: 'lobby_update', lobby: this.getLobbyState() });
    return slot;
  }

  leave(clientId: string): void {
    let leavingSlot: PlayerSlot | null = null;
    for (const [slot, client] of this.clients.entries()) {
      if (client.id === clientId) {
        leavingSlot = slot;
        break;
      }
    }
    if (!leavingSlot) return;

    this.clients.delete(leavingSlot);

    if (this.clients.size === 0) {
      this.cleanup();
      this.onEmpty(this.code);
      return;
    }

    // 남은 플레이어 처리
    const remaining = Array.from(this.clients.values())[0];

    if (this.status === 'playing' && this.state) {
      this.stopSimulation();
      this.state.phase = 'ended';
      this.state.winnerId = remaining.slot;
      this.status = 'opponent_left';
      remaining.ready = false;
      remaining.rematchWanted = false;

      this.send(remaining.ws, {
        type: 'opponent_disconnected',
        winnerSlot: remaining.slot,
        message: '상대방의 연결이 끊어져 승리 처리되었습니다.',
      });
      this.broadcast({ type: 'lobby_update', lobby: this.getLobbyState() });
      return;
    }

    if (this.status === 'countdown') {
      this.cancelCountdown();
    }

    this.status = 'waiting';
    remaining.ready = false;
    remaining.rematchWanted = false;
    this.broadcast({ type: 'lobby_update', lobby: this.getLobbyState() });
  }

  handleSetReady(clientId: string, ready: boolean): void {
    if (this.status !== 'waiting' && this.status !== 'countdown') return;
    const client = this.findClient(clientId);
    if (!client) return;

    client.ready = ready;

    if (!ready && this.status === 'countdown') {
      this.cancelCountdown();
      this.status = 'waiting';
    }

    const p1 = this.clients.get('p1');
    const p2 = this.clients.get('p2');
    if (p1?.ready && p2?.ready && this.status === 'waiting') {
      this.startCountdown();
    } else {
      this.broadcast({ type: 'lobby_update', lobby: this.getLobbyState() });
    }
  }

  handleInput(clientId: string, seq: number, input: InputFrame): void {
    if (this.status !== 'playing') return;
    const client = this.findClient(clientId);
    if (!client) return;
    if (seq < client.lastSeq) return;

    client.lastSeq = seq;
    if (input.jumpPressed) {
      client.jumpPressedQueued = true;
    }
    client.latestInput = {
      tick: input.tick,
      moveX: input.moveX === -1 || input.moveX === 1 ? input.moveX : 0,
      jump: Boolean(input.jump),
      jumpPressed: false,
      dropDown: Boolean(input.dropDown),
      attack: Boolean(input.attack),
      useItem: Boolean(input.useItem),
    };
  }

  handleRematch(clientId: string): void {
    if (this.status !== 'ended') return;
    const client = this.findClient(clientId);
    if (!client) return;
    client.rematchWanted = true;

    const p1 = this.clients.get('p1');
    const p2 = this.clients.get('p2');
    if (p1?.rematchWanted && p2?.rematchWanted) {
      p1.rematchWanted = false;
      p2.rematchWanted = false;
      this.startMatch();
    } else {
      this.broadcast({ type: 'lobby_update', lobby: this.getLobbyState() });
    }
  }

  private startCountdown(): void {
    this.cancelCountdown();
    this.status = 'countdown';
    this.countdown = 3;
    this.broadcast({ type: 'lobby_update', lobby: this.getLobbyState() });

    this.countdownTimer = setInterval(() => {
      if (this.countdown === null) return;
      this.countdown -= 1;
      if (this.countdown <= 0) {
        this.cancelCountdown();
        this.startMatch();
      } else {
        this.broadcast({ type: 'lobby_update', lobby: this.getLobbyState() });
      }
    }, 1000);
  }

  private cancelCountdown(): void {
    if (this.countdownTimer) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
    this.countdown = null;
  }

  private startMatch(): void {
    this.stopSimulation();
    const seed = Math.floor(Math.random() * 0xffffffff);
    this.state = createInitialState('local2p', seed);
    this.pendingEvents = [];
    this.ticksSinceBroadcast = 0;
    this.status = 'playing';

    for (const c of this.clients.values()) {
      c.latestInput = { ...EMPTY_INPUT };
      c.jumpPressedQueued = false;
      c.lastSeq = 0;
      c.rematchWanted = false;
    }

    this.broadcast({ type: 'lobby_update', lobby: this.getLobbyState() });
    this.broadcast({ type: 'match_start', state: this.state });

    // 60Hz 고정 타임스텝 시뮬레이션 루프
    const tickMs = Math.round(FIXED_DT * 1000);
    this.simTimer = setInterval(() => this.tick(), tickMs);
  }

  private tick(): void {
    if (!this.state || this.status !== 'playing') return;

    const inputs: Record<string, InputFrame> = {};
    for (const slot of ['p1', 'p2'] as const) {
      const c = this.clients.get(slot);
      if (c) {
        inputs[slot] = {
          ...c.latestInput,
          tick: this.state.tick,
          jumpPressed: c.jumpPressedQueued,
        };
        c.jumpPressedQueued = false;
      } else {
        inputs[slot] = { ...EMPTY_INPUT, tick: this.state.tick };
      }
    }

    stepGame(this.state, inputs, FIXED_DT);

    if (this.state.events.length > 0) {
      this.pendingEvents.push(...this.state.events);
    }

    this.ticksSinceBroadcast += 1;
    const hasImportantEvent =
      this.state.phase === 'ended' ||
      this.state.events.some((e) => e.kind === 'ko' || e.kind === 'bomb_explode');

    // 30Hz 브로드캐스트(2틱마다) 또는 KO/종료 시 즉시 전송
    if (this.ticksSinceBroadcast >= 2 || hasImportantEvent) {
      this.ticksSinceBroadcast = 0;
      const eventsToSend = this.pendingEvents;
      this.pendingEvents = [];

      this.broadcast({
        type: 'snapshot',
        serverTick: this.state.tick,
        state: this.state,
        events: eventsToSend,
        ackSeq: {
          p1: this.clients.get('p1')?.lastSeq ?? 0,
          p2: this.clients.get('p2')?.lastSeq ?? 0,
        },
      });
    }

    if (this.state.phase === 'ended') {
      this.status = 'ended';
      this.stopSimulation();
      this.broadcast({ type: 'lobby_update', lobby: this.getLobbyState() });
    }
  }

  private stopSimulation(): void {
    if (this.simTimer) {
      clearInterval(this.simTimer);
      this.simTimer = null;
    }
  }

  private cleanup(): void {
    this.cancelCountdown();
    this.stopSimulation();
    this.state = null;
  }

  private findClient(clientId: string): ConnectedClient | null {
    for (const c of this.clients.values()) {
      if (c.id === clientId) return c;
    }
    return null;
  }

  private getLobbyState(): LobbyState {
    const p1 = this.clients.get('p1');
    const p2 = this.clients.get('p2');
    return {
      code: this.code,
      status: this.status,
      countdown: this.countdown,
      slots: {
        p1: {
          slot: 'p1',
          connected: Boolean(p1),
          ready: Boolean(p1?.ready),
          rematchWanted: Boolean(p1?.rematchWanted),
        },
        p2: {
          slot: 'p2',
          connected: Boolean(p2),
          ready: Boolean(p2?.ready),
          rematchWanted: Boolean(p2?.rematchWanted),
        },
      },
    };
  }

  private send(ws: WebSocket, msg: ServerMessage): void {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }

  private broadcast(msg: ServerMessage): void {
    const payload = JSON.stringify(msg);
    for (const c of this.clients.values()) {
      if (c.ws.readyState === c.ws.OPEN) {
        c.ws.send(payload);
      }
    }
  }
}
