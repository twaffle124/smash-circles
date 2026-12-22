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

const BASE_INTERP_DELAY_MS = 105;
const MIN_INTERP_DELAY_MS = 100;
const MAX_INTERP_DELAY_MS = 160;
const MAX_SNAPSHOTS = 16;
const TELEPORT_SNAP_DIST = 250; // 리스폰/KO 등 급격한 이동은 즉시 스냅
const RECONCILE_DEADZONE_PX = 3; // 3px 미만 미세 오차 무시
const RECONCILE_SNAP_PX = 90; // 90px 이상 오차(강한 넉백/리스폰)는 즉시 스냅
const RECONCILE_BLEND = 0.25; // 부드러운 수렴 비율 (25%)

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
 * - 상대 플레이어/상자/투사체: 타임스탬프 버퍼 기반 유동 보간(Interpolation) + 250px 이상 즉시 스냅
 * - 내 플레이어(mySlot): 경량 클라이언트 예측(Prediction) + lastProcessedSeq 기반 부드러운 보정(Reconciliation)
 */
export class NetworkSync {
  private mySlot: PlayerSlot;
  private snapshots: TimedSnapshot[] = [];
  private pendingInputs: PendingInput[] = [];
  private predictedMe: PlayerState | null = null;
  private latestState: GameState | null = null;
  private interpDelayMs = BASE_INTERP_DELAY_MS;
  private visualOffsetX = 0;
  private visualOffsetY = 0;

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
    this.interpDelayMs = BASE_INTERP_DELAY_MS;
    this.visualOffsetX = 0;
    this.visualOffsetY = 0;
    const me = initialState.players.find((p) => p.id === this.mySlot);
    this.predictedMe = me ? clonePlayer(me) : null;
  }

  /**
   * 핑(RTT)에 따라 보간 지연을 95ms~180ms 범위에서 유동 조정
   */
  updateRtt(rttMs: number): void {
    const target = Math.max(
      MIN_INTERP_DELAY_MS,
      Math.min(MAX_INTERP_DELAY_MS, Math.round(BASE_INTERP_DELAY_MS + rttMs * 0.25)),
    );
    this.interpDelayMs = lerp(this.interpDelayMs, target, 0.2);
  }

  /**
   * 내 플레이어 입력에 대한 경량 로컬 예측 실행 + 시각적 오프셋 감쇠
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

    // 시각적 보정 오프셋을 매 프레임 부드럽게 0으로 감쇠
    this.visualOffsetX *= 0.78;
    this.visualOffsetY *= 0.78;
    if (Math.abs(this.visualOffsetX) < 0.25) this.visualOffsetX = 0;
    if (Math.abs(this.visualOffsetY) < 0.25) this.visualOffsetY = 0;
  }

  /**
   * 서버 스냅샷 수신 및 내 캐릭터 Smooth Reconciliation
   */
  pushSnapshot(
    serverTick: number,
    state: GameState,
    lastProcessedSeqMap: Record<PlayerSlot, number>,
  ): void {
    const now = performance.now();
    this.latestState = state;
    this.snapshots.push({ receivedAt: now, serverTick, state });
    if (this.snapshots.length > MAX_SNAPSHOTS) {
      this.snapshots.shift();
    }

    const myAck = lastProcessedSeqMap[this.mySlot] ?? 0;
    this.pendingInputs = this.pendingInputs.filter((p) => p.seq > myAck);

    const authMe = state.players.find((p) => p.id === this.mySlot);
    if (!authMe) return;

    // 서버 권위 상태에서 아직 서버에 반영되지 않은 입력만 재적용
    const reconciled = clonePlayer(authMe);
    if (reconciled.alive && state.phase === 'playing') {
      for (const pending of this.pendingInputs) {
        applyPlayerMovement(reconciled, pending.input, FIXED_DT);
        resolvePlayerPlatforms(reconciled, state.platforms);
      }
    }

    if (!this.predictedMe || !this.predictedMe.alive || !reconciled.alive) {
      this.predictedMe = reconciled;
      this.visualOffsetX = 0;
      this.visualOffsetY = 0;
      return;
    }

    const dx = reconciled.pos.x - this.predictedMe.pos.x;
    const dy = reconciled.pos.y - this.predictedMe.pos.y;
    const dist = Math.hypot(dx, dy);

    if (dist < RECONCILE_DEADZONE_PX) {
      // 미세 떨림 방지: 무시
      return;
    }

    if (dist >= RECONCILE_SNAP_PX || reconciled.hitstunTimer > 0) {
      // 강한 넉백, 리스폰 등 큰 변화: 즉시 스냅
      this.predictedMe = reconciled;
      this.visualOffsetX = 0;
      this.visualOffsetY = 0;
    } else {
      // 3px <= dist < 90px: 25%씩 부드럽게 수렴 + 시각적 오프셋 보정
      const blendX = lerp(this.predictedMe.pos.x, reconciled.pos.x, RECONCILE_BLEND);
      const blendY = lerp(this.predictedMe.pos.y, reconciled.pos.y, RECONCILE_BLEND);
      this.visualOffsetX += this.predictedMe.pos.x - blendX;
      this.visualOffsetY += this.predictedMe.pos.y - blendY;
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
    const renderTime = nowMs - this.interpDelayMs;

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
        const px = this.predictedMe.pos.x + this.visualOffsetX;
        const py = this.predictedMe.pos.y + this.visualOffsetY;
        return {
          ...this.predictedMe,
          pos: { x: px, y: py },
          prevPos: { x: px, y: py },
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

      // 리스폰/KO 등 급격한 이동(250px 이상)은 즉시 스냅
      const jumpDist = Math.hypot(pTo.pos.x - pFrom.pos.x, pTo.pos.y - pFrom.pos.y);
      if (jumpDist >= TELEPORT_SNAP_DIST) return pTo;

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
      if (Math.hypot(cTo.pos.x - cFrom.pos.x, cTo.pos.y - cFrom.pos.y) >= TELEPORT_SNAP_DIST) {
        return cTo;
      }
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
      if (Math.hypot(oTo.pos.x - oFrom.pos.x, oTo.pos.y - oFrom.pos.y) >= TELEPORT_SNAP_DIST) {
        return oTo;
      }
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
