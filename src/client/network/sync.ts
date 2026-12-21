import type { GameState, InputFrame, PlayerState } from '../../game-core/types';
import { FIXED_DT } from '../../game-core/constants';
import {
  applyPlayerMovement,
  resolvePlayerPlatforms,
  updatePlayerAnimState,
} from '../../game-core/physics';
import type { PlayerSlot } from '../../../server/protocol';

interface TimedSnapshot {
  receivedAt: number;
  serverTick: number;
  state: GameState;
}

interface PendingInput {
  seq: number;
  input: InputFrame;
}

const INTERP_DELAY_MS = 55;
const MAX_SNAPSHOTS = 10;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clonePlayer(p: PlayerState): PlayerState {
  return {
    ...p,
    pos: { ...p.pos },
    prevPos: { ...p.prevPos },
    vel: { ...p.vel },
    attackHitIds: [...p.attackHitIds],
    weapon: p.weapon ? { ...p.weapon } : null,
  };
}

/**
 * 클라이언트 동기화 매니저:
 * - 상대 플레이어/상자/투사체: 서버 스냅샷 버퍼 기반 보간(Interpolation)
 * - 내 플레이어(mySlot): 경량 클라이언트 예측(Prediction) + 서버 스냅샷 수신 시 부드러운 보정(Reconciliation)
 */
export class NetworkSync {
  private mySlot: PlayerSlot;
  private snapshots: TimedSnapshot[] = [];
  private pendingInputs: PendingInput[] = [];
  private predictedMe: PlayerState | null = null;
  private latestState: GameState | null = null;

  constructor(mySlot: PlayerSlot) {
    this.mySlot = mySlot;
  }

  reset(initialState: GameState): void {
    this.snapshots = [
      {
        receivedAt: performance.now(),
        serverTick: initialState.tick,
        state: initialState,
      },
    ];
    this.pendingInputs = [];
    this.latestState = initialState;
    const me = initialState.players.find((p) => p.id === this.mySlot);
    this.predictedMe = me ? clonePlayer(me) : null;
  }

  /**
   * 내 플레이어 입력에 대한 경량 로컬 예측 실행
   */
  applyLocalInput(seq: number, input: InputFrame): void {
    if (!this.predictedMe || !this.latestState || !this.predictedMe.alive) return;
    if (this.latestState.phase !== 'playing') return;

    this.pendingInputs.push({ seq, input: { ...input } });
    if (this.pendingInputs.length > 60) {
      this.pendingInputs.shift();
    }

    applyPlayerMovement(this.predictedMe, input, FIXED_DT);
    resolvePlayerPlatforms(this.predictedMe, this.latestState.platforms);
    updatePlayerAnimState(this.predictedMe, FIXED_DT);
  }

  /**
   * 서버 스냅샷 수신 및 내 캐릭터 Reconciliation
   */
  pushSnapshot(
    serverTick: number,
    state: GameState,
    ackSeq: Record<PlayerSlot, number>,
  ): void {
    const now = performance.now();
    this.latestState = state;
    this.snapshots.push({ receivedAt: now, serverTick, state });
    if (this.snapshots.length > MAX_SNAPSHOTS) {
      this.snapshots.shift();
    }

    const myAck = ackSeq[this.mySlot] ?? 0;
    this.pendingInputs = this.pendingInputs.filter((p) => p.seq > myAck);

    const authMe = state.players.find((p) => p.id === this.mySlot);
    if (!authMe) return;

    // 서버 권위 상태에서 미확인 입력만 재적용하여 목표 예측 상태 계산
    const reconciled = clonePlayer(authMe);
    if (reconciled.alive && state.phase === 'playing') {
      for (const pending of this.pendingInputs) {
        applyPlayerMovement(reconciled, pending.input, FIXED_DT);
        resolvePlayerPlatforms(reconciled, state.platforms);
      }
    }

    if (!this.predictedMe || !this.predictedMe.alive || !reconciled.alive) {
      this.predictedMe = reconciled;
      return;
    }

    // 작은 위치 오차(< 55px)는 부드럽게 보정, 큰 변동(넉백/리스폰/KO)은 즉시 스냅
    const err = Math.hypot(
      reconciled.pos.x - this.predictedMe.pos.x,
      reconciled.pos.y - this.predictedMe.pos.y,
    );
    if (err > 55 || reconciled.hitstunTimer > 0) {
      this.predictedMe = reconciled;
    } else {
      const blendX = lerp(this.predictedMe.pos.x, reconciled.pos.x, 0.35);
      const blendY = lerp(this.predictedMe.pos.y, reconciled.pos.y, 0.35);
      this.predictedMe = {
        ...reconciled,
        pos: { x: blendX, y: blendY },
        prevPos: { x: blendX, y: blendY },
      };
    }
  }

  getLatestState(): GameState | null {
    return this.latestState;
  }

  /**
   * 렌더링용 통합 GameState 생성
   */
  buildRenderState(nowMs: number): GameState | null {
    if (this.snapshots.length === 0) return null;

    const latest = this.snapshots[this.snapshots.length - 1];
    const renderTime = nowMs - INTERP_DELAY_MS;

    let from = this.snapshots[0];
    let to = latest;
    for (let i = this.snapshots.length - 1; i >= 1; i--) {
      if (this.snapshots[i - 1].receivedAt <= renderTime) {
        from = this.snapshots[i - 1];
        to = this.snapshots[i];
        break;
      }
    }

    const span = Math.max(1, to.receivedAt - from.receivedAt);
    const t = Math.max(0, Math.min(1, (renderTime - from.receivedAt) / span));

    const players = to.state.players.map((pTo) => {
      if (pTo.id === this.mySlot && this.predictedMe) {
        return {
          ...this.predictedMe,
          // 서버 권위 전투 수치/아이템은 항상 최신 스냅샷 반영
          percent: pTo.percent,
          stocks: pTo.stocks,
          weapon: pTo.weapon,
          item: pTo.item,
          giantTimer: pTo.giantTimer,
          invulnTimer: pTo.invulnTimer,
          hitFlashTimer: pTo.hitFlashTimer,
          attackActiveTimer: pTo.attackActiveTimer,
          attackKind: pTo.attackKind,
          dryerActive: pTo.dryerActive,
        };
      }
      const pFrom = from.state.players.find((p) => p.id === pTo.id);
      if (!pFrom || !pFrom.alive || !pTo.alive) return pTo;
      const ix = lerp(pFrom.pos.x, pTo.pos.x, t);
      const iy = lerp(pFrom.pos.y, pTo.pos.y, t);
      return {
        ...pTo,
        pos: { x: ix, y: iy },
        prevPos: { x: ix, y: iy },
      };
    });

    const crates = to.state.crates.map((cTo) => {
      const cFrom = from.state.crates.find((c) => c.id === cTo.id);
      if (!cFrom) return cTo;
      const ix = lerp(cFrom.pos.x, cTo.pos.x, t);
      const iy = lerp(cFrom.pos.y, cTo.pos.y, t);
      return {
        ...cTo,
        pos: { x: ix, y: iy },
        prevPos: { x: ix, y: iy },
      };
    });

    const objects = to.state.objects.map((oTo) => {
      const oFrom = from.state.objects.find((o) => o.id === oTo.id);
      if (!oFrom) return oTo;
      const ix = lerp(oFrom.pos.x, oTo.pos.x, t);
      const iy = lerp(oFrom.pos.y, oTo.pos.y, t);
      return {
        ...oTo,
        pos: { x: ix, y: iy },
        prevPos: { x: ix, y: iy },
      };
    });

    return {
      ...to.state,
      players,
      crates,
      objects,
    };
  }
}
