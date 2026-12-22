import {
  type Connection,
  Server,
  routePartykitRequest,
} from 'partyserver';
import type { GameEvent, GameState, InputFrame } from '../src/game-core/types';
import { FIXED_DT, PLAYER_SLOTS } from '../src/game-core/constants';
import { createInitialState } from '../src/game-core/init';
import { stepGame } from '../src/game-core/step';
import { computeAiInput } from '../src/game-core/ai';
import type {
  ClientMessage,
  LobbyState,
  PlayerSlot,
  RoomStatus,
  ServerMessage,
} from './protocol';

export interface Env {
  SMASH_ROOM: DurableObjectNamespace<SmashRoom>;
}

interface ConnectedClient {
  id: string;
  slot: PlayerSlot;
  name: string;
  conn: Connection;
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

const MAX_PLAYERS = 4;

/**
 * Cloudflare Workers + PartyServer (Durable Objects) 기반 권위 게임 룸.
 * - 60Hz 고정 타임스텝 시뮬레이션 (src/game-core/step.ts 재사용)
 * - 30Hz (2틱마다 1회) 스냅샷 브로드캐스트 (serverTick, lastProcessedSeq 포함)
 */
export class SmashRoom extends Server<Env> {
  private clients = new Map<PlayerSlot, ConnectedClient>();
  private status: RoomStatus = 'waiting';
  private countdown: number | null = null;
  private countdownTimer: ReturnType<typeof setInterval> | null = null;
  private simTimer: ReturnType<typeof setInterval> | null = null;
  private state: GameState | null = null;
  private activeSlots: PlayerSlot[] = [];
  private aiSlots = new Set<PlayerSlot>();
  private pendingEvents: GameEvent[] = [];
  private ticksSinceBroadcast = 0;

  onConnect(conn: Connection): void {
    const slot = PLAYER_SLOTS.find((s) => !this.clients.has(s) && !this.aiSlots.has(s)) ?? null;
    if (!slot || this.clients.size >= MAX_PLAYERS) {
      this.send(conn, {
        type: 'room_error',
        code: 'ROOM_FULL',
        message: '정원(4명)이 가득 찬 방입니다.',
      });
      conn.close(1008, 'room full');
      return;
    }

    this.aiSlots.delete(slot);

    this.clients.set(slot, {
      id: conn.id,
      slot,
      name: slot.toUpperCase(),
      conn,
      ready: false,
      rematchWanted: false,
      latestInput: { ...EMPTY_INPUT },
      jumpPressedQueued: false,
      lastSeq: 0,
    });

    if (this.status === 'opponent_left') {
      this.status = 'waiting';
      this.state = null;
    }

    this.send(conn, {
      type: 'room_joined',
      code: this.name,
      slot,
      lobby: this.getLobbyState(),
    });
    this.broadcastMsg({ type: 'lobby_update', lobby: this.getLobbyState() });
  }

  onMessage(conn: Connection, raw: string | ArrayBuffer): void {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw)) as ClientMessage;
    } catch {
      this.send(conn, {
        type: 'room_error',
        code: 'BAD_REQUEST',
        message: '잘못된 메시지 형식입니다.',
      });
      return;
    }

    if (msg.type === 'ping') {
      this.send(conn, { type: 'pong', sentAt: msg.sentAt });
      return;
    }

    if (msg.type === 'set_ready') {
      this.handleSetReady(conn.id, msg.ready);
    } else if (msg.type === 'set_name') {
      const client = this.findClient(conn.id);
      if (client) {
        const cleaned = (msg.name || '').trim().slice(0, 12);
        client.name = cleaned || client.slot.toUpperCase();
        this.broadcastMsg({ type: 'lobby_update', lobby: this.getLobbyState() });
      }
    } else if (msg.type === 'add_ai') {
      this.handleAddAi(msg.slot);
    } else if (msg.type === 'remove_ai') {
      this.handleRemoveAi(msg.slot);
    } else if (msg.type === 'input') {
      this.handleInput(conn.id, msg.seq, msg.input);
    } else if (msg.type === 'rematch') {
      this.handleRematch(conn.id);
    } else if (msg.type === 'leave_room') {
      conn.close(1000, 'leave');
    }
  }

  onClose(conn: Connection): void {
    let leavingSlot: PlayerSlot | null = null;
    for (const [slot, client] of this.clients.entries()) {
      if (client.id === conn.id) {
        leavingSlot = slot;
        break;
      }
    }
    if (!leavingSlot) return;
    this.clients.delete(leavingSlot);

    if (this.clients.size === 0) {
      this.cleanup();
      return;
    }

    if (this.status === 'playing' && this.state) {
      const remaining = Array.from(this.clients.values())[0];
      this.stopSimulation();
      this.state.phase = 'ended';
      this.state.winnerId = remaining.slot;
      this.status = 'opponent_left';
      remaining.ready = false;
      remaining.rematchWanted = false;
      this.send(remaining.conn, {
        type: 'opponent_disconnected',
        winnerSlot: remaining.slot,
        message: '상대방의 연결이 끊어져 승리 처리되었습니다.',
      });
      this.broadcastMsg({ type: 'lobby_update', lobby: this.getLobbyState() });
      return;
    }

    if (this.status === 'countdown') {
      this.cancelCountdown();
      this.status = 'waiting';
    }
    for (const c of this.clients.values()) {
      c.ready = false;
      c.rematchWanted = false;
    }
    this.broadcastMsg({ type: 'lobby_update', lobby: this.getLobbyState() });
  }

  private handleSetReady(clientId: string, ready: boolean): void {
    if (this.status !== 'waiting' && this.status !== 'countdown') return;
    const client = this.findClient(clientId);
    if (!client) return;

    client.ready = ready;
    if (!ready && this.status === 'countdown') {
      this.cancelCountdown();
      this.status = 'waiting';
    }

    if (this.allReadyToStart() && this.status === 'waiting') {
      this.startCountdown();
    } else {
      this.broadcastMsg({ type: 'lobby_update', lobby: this.getLobbyState() });
    }
  }

  private handleAddAi(requestedSlot?: PlayerSlot): void {
    if (this.status !== 'waiting') return;
    const slot =
      requestedSlot && !this.clients.has(requestedSlot) && !this.aiSlots.has(requestedSlot)
        ? requestedSlot
        : PLAYER_SLOTS.find((s) => s !== 'p1' && !this.clients.has(s) && !this.aiSlots.has(s));
    if (!slot) return;
    this.aiSlots.add(slot);
    this.broadcastMsg({ type: 'lobby_update', lobby: this.getLobbyState() });
  }

  private handleRemoveAi(requestedSlot?: PlayerSlot): void {
    if (this.aiSlots.size === 0) return;
    if (requestedSlot) {
      this.aiSlots.delete(requestedSlot);
    } else {
      const last = Array.from(this.aiSlots).pop();
      if (last) this.aiSlots.delete(last);
    }
    if (this.status === 'countdown') {
      this.cancelCountdown();
      this.status = 'waiting';
    }
    this.broadcastMsg({ type: 'lobby_update', lobby: this.getLobbyState() });
  }

  private handleInput(clientId: string, seq: number, input: InputFrame): void {
    if (this.status !== 'playing') return;
    const client = this.findClient(clientId);
    if (!client || seq < client.lastSeq) return;

    client.lastSeq = seq;
    if (input.jumpPressed) client.jumpPressedQueued = true;
    client.latestInput = {
      tick: input.tick,
      moveX: input.moveX === -1 || input.moveX === 1 ? input.moveX : 0,
      aimY: input.aimY === -1 || input.aimY === 1 ? input.aimY : 0,
      jump: Boolean(input.jump),
      jumpPressed: false,
      dropDown: Boolean(input.dropDown),
      attack: Boolean(input.attack),
      useItem: Boolean(input.useItem),
    };
  }

  private handleRematch(clientId: string): void {
    if (this.status !== 'ended') return;
    const client = this.findClient(clientId);
    if (!client) return;
    client.rematchWanted = true;

    const allWant =
      this.clients.size > 0 && Array.from(this.clients.values()).every((c) => c.rematchWanted);
    if (allWant) {
      for (const c of this.clients.values()) c.rematchWanted = false;
      this.startMatch();
    } else {
      this.broadcastMsg({ type: 'lobby_update', lobby: this.getLobbyState() });
    }
  }

  private allReadyToStart(): boolean {
    const total = this.clients.size + this.aiSlots.size;
    if (total < 2) return false;
    return Array.from(this.clients.values()).every((c) => c.ready);
  }

  private startCountdown(): void {
    this.cancelCountdown();
    this.status = 'countdown';
    this.countdown = 3;
    this.broadcastMsg({ type: 'lobby_update', lobby: this.getLobbyState() });

    this.countdownTimer = setInterval(() => {
      if (this.countdown === null) return;
      this.countdown -= 1;
      if (this.countdown <= 0) {
        this.cancelCountdown();
        this.startMatch();
      } else {
        this.broadcastMsg({ type: 'lobby_update', lobby: this.getLobbyState() });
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
    this.activeSlots = PLAYER_SLOTS.filter(
      (s): s is PlayerSlot => this.clients.has(s) || this.aiSlots.has(s),
    );
    const nameMap: Record<string, string> = {};
    for (const slot of this.activeSlots) {
      const c = this.clients.get(slot);
      nameMap[slot] = c ? c.name : this.aiSlots.has(slot) ? 'AI' : slot.toUpperCase();
    }
    this.state = createInitialState('local2p', seed, this.activeSlots, nameMap);
    this.pendingEvents = [];
    this.ticksSinceBroadcast = 0;
    this.status = 'playing';

    for (const c of this.clients.values()) {
      c.latestInput = { ...EMPTY_INPUT };
      c.jumpPressedQueued = false;
      c.lastSeq = 0;
      c.rematchWanted = false;
    }

    this.broadcastMsg({ type: 'lobby_update', lobby: this.getLobbyState() });
    this.broadcastMsg({ type: 'match_start', state: this.state });

    const tickMs = Math.round(FIXED_DT * 1000);
    this.simTimer = setInterval(() => this.tick(), tickMs);
  }

  private tick(): void {
    if (!this.state || this.status !== 'playing') return;

    const inputs: Record<string, InputFrame> = {};
    for (const slot of this.activeSlots) {
      if (this.aiSlots.has(slot) && !this.clients.has(slot)) {
        inputs[slot] = computeAiInput(this.state, slot);
        continue;
      }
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
    const important =
      this.state.phase === 'ended' ||
      this.state.events.some((e) => e.kind === 'ko' || e.kind === 'bomb_explode');

    if (this.ticksSinceBroadcast >= 2 || important) {
      this.ticksSinceBroadcast = 0;
      const events = this.pendingEvents;
      this.pendingEvents = [];

      const lastProcessedSeq: Record<PlayerSlot, number> = {
        p1: this.clients.get('p1')?.lastSeq ?? 0,
        p2: this.clients.get('p2')?.lastSeq ?? 0,
        p3: this.clients.get('p3')?.lastSeq ?? 0,
        p4: this.clients.get('p4')?.lastSeq ?? 0,
      };

      this.broadcastMsg({
        type: 'snapshot',
        serverTick: this.state.tick,
        state: this.state,
        events,
        ackSeq: lastProcessedSeq,
        lastProcessedSeq,
      });
    }

    if (this.state.phase === 'ended') {
      this.status = 'ended';
      this.stopSimulation();
      this.broadcastMsg({ type: 'lobby_update', lobby: this.getLobbyState() });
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

  private findClient(id: string): ConnectedClient | null {
    for (const c of this.clients.values()) {
      if (c.id === id) return c;
    }
    return null;
  }

  private getLobbyState(): LobbyState {
    const slots = {} as LobbyState['slots'];
    for (const slot of PLAYER_SLOTS) {
      const c = this.clients.get(slot);
      const isAi = this.aiSlots.has(slot) && !c;
      slots[slot] = {
        slot,
        connected: Boolean(c) || isAi,
        ready: Boolean(c?.ready) || isAi,
        rematchWanted: Boolean(c?.rematchWanted),
        isAi,
        name: isAi ? 'AI' : c?.name,
      };
    }
    return {
      code: this.name,
      status: this.status,
      countdown: this.countdown,
      slots,
    };
  }

  private send(conn: Connection, msg: ServerMessage): void {
    conn.send(JSON.stringify(msg));
  }

  private broadcastMsg(msg: ServerMessage): void {
    this.broadcast(JSON.stringify(msg));
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    return (
      (await routePartykitRequest(request, env)) ||
      new Response('Smash Circles Worker OK', { status: 200 })
    );
  },
};
