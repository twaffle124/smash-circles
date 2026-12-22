import type { GameEvent, GameState, InputFrame } from '../src/game-core/types';

export type PlayerSlot = 'p1' | 'p2' | 'p3' | 'p4';

export type RoomStatus =
  | 'waiting'
  | 'countdown'
  | 'playing'
  | 'ended'
  | 'opponent_left';

export interface LobbySlotInfo {
  slot: PlayerSlot;
  connected: boolean;
  ready: boolean;
  rematchWanted: boolean;
  isAi?: boolean;
  name?: string;
}

export interface LobbyState {
  code: string;
  status: RoomStatus;
  countdown: number | null; // 3, 2, 1
  slots: Record<PlayerSlot, LobbySlotInfo>;
}

export type RoomErrorCode =
  | 'INVALID_CODE'
  | 'NOT_FOUND'
  | 'ROOM_FULL'
  | 'BAD_REQUEST';

export type ClientMessage =
  | { type: 'create_room' }
  | { type: 'join_room'; code: string }
  | { type: 'set_ready'; ready: boolean }
  | { type: 'set_name'; name: string }
  | { type: 'add_ai'; slot?: PlayerSlot }
  | { type: 'remove_ai'; slot?: PlayerSlot }
  | { type: 'input'; seq: number; input: InputFrame }
  | { type: 'rematch' }
  | { type: 'leave_room' }
  | { type: 'ping'; sentAt: number };

export type ServerMessage =
  | { type: 'room_joined'; code: string; slot: PlayerSlot; lobby: LobbyState }
  | { type: 'room_error'; code: RoomErrorCode; message: string }
  | { type: 'lobby_update'; lobby: LobbyState }
  | { type: 'match_start'; state: GameState }
  | {
      type: 'snapshot';
      serverTick: number;
      state: GameState;
      events: GameEvent[];
      ackSeq: Record<PlayerSlot, number>;
      lastProcessedSeq: Record<PlayerSlot, number>;
    }
  | {
      type: 'opponent_disconnected';
      winnerSlot: PlayerSlot | null;
      message: string;
    }
  | { type: 'pong'; sentAt: number };
