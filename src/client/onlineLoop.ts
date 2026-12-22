import type { GameEvent, GameState } from '../game-core/types';
import { FIXED_DT, MAX_FRAME_DT } from '../game-core/constants';
import { CanvasRenderer } from './renderer/canvasRenderer';
import { KeyboardInput } from './input/keyboardInput';
import { TouchInputState, mergeInputs } from './input/touchInput';
import { sfx } from './audio/sfx';
import type { HudSnapshot } from './loop';
import type { OnlineTransport } from './network/transport';
import { NetworkSync } from './network/sync';
import type { PlayerSlot } from '../../server/protocol';

function buildOnlineHud(state: GameState, banner: string | null): HudSnapshot {
  const winner = state.winnerId
    ? state.players.find((p) => p.id === state.winnerId) ?? null
    : null;
  return {
    phase: state.phase,
    elapsedSeconds: Math.floor(state.elapsedTime),
    winnerId: state.winnerId,
    winnerName: winner ? winner.name : null,
    banner,
    players: state.players.map((p) => ({
      id: p.id,
      name: p.name,
      color: p.color,
      accentColor: p.accentColor,
      percent: Math.floor(p.percent),
      stocks: p.stocks,
      weaponType: p.weapon?.type ?? null,
      weaponAmmo: p.weapon ? p.weapon.ammo : 0,
      weaponMaxAmmo: p.weapon ? p.weapon.maxAmmo : 0,
      itemType: p.item,
      giant: p.giantTimer > 0,
    })),
  };
}

/**
 * 온라인 대전 전용 클라이언트 컨트롤러.
 * 내 입력만 서버로 전송하고, 서버 스냅샷을 보간/예측 보정해 렌더링합니다.
 */
export class OnlineGameController {
  private renderer: CanvasRenderer;
  private keyboard = new KeyboardInput();
  readonly touch = new TouchInputState();
  private transport: OnlineTransport;
  private sync: NetworkSync;
  private rafId: number | null = null;
  private lastTime = 0;
  private accumulator = 0;
  private seq = 0;
  private bannerText: string | null = '시작!';
  private bannerTimer = 0.85;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  constructor(
    canvas: HTMLCanvasElement,
    mySlot: PlayerSlot,
    initialState: GameState,
    transport: OnlineTransport,
    onHudUpdate: (snapshot: HudSnapshot) => void,
  ) {
    this.renderer = new CanvasRenderer(canvas);
    this.transport = transport;
    this.sync = new NetworkSync(mySlot);
    this.sync.reset(initialState);
    this.onHudUpdate = onHudUpdate;
  }

  start(): void {
    this.keyboard.attach();
    this.resize();
    const state = this.sync.getLatestState();
    if (state) {
      this.onHudUpdate(buildOnlineHud(state, this.bannerText));
    }
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.frame);
  }

  stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.keyboard.detach();
    this.touch.clearAll();
  }

  resetMatch(initialState: GameState): void {
    this.sync.reset(initialState);
    this.renderer.effects.clear();
    this.seq = 0;
    this.bannerText = '시작!';
    this.bannerTimer = 0.85;
    this.onHudUpdate(buildOnlineHud(initialState, this.bannerText));
  }

  onServerSnapshot(
    serverTick: number,
    state: GameState,
    events: GameEvent[],
    lastProcessedSeq: Record<PlayerSlot, number>,
  ): void {
    const rtt = this.transport.getRtt();
    if (rtt !== null) {
      this.sync.updateRtt(rtt);
    }
    this.sync.pushSnapshot(serverTick, state, lastProcessedSeq);

    if (events.length > 0) {
      this.renderer.effects.handleEvents(events);
      sfx.playEvents(events);
      const elim = events.find((ev) => ev.kind === 'ko' && ev.eliminated);
      if (elim) {
        this.bannerText = `${elim.playerName || '플레이어'} 탈락!`;
        this.bannerTimer = 1.2;
      }
    }

    this.onHudUpdate(buildOnlineHud(state, this.bannerText));
  }

  resize(): void {
    this.renderer.resize(window.innerWidth, window.innerHeight);
  }

  private frame = (now: number): void => {
    const rawDt = Math.min(MAX_FRAME_DT, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.accumulator += rawDt;

    const latest = this.sync.getLatestState();
    while (this.accumulator >= FIXED_DT) {
      if (latest && latest.phase === 'playing') {
        const kb = this.keyboard.sample('p1', latest.tick);
        const touch = this.touch.sample(latest.tick);
        const merged = mergeInputs(kb, touch);

        this.seq += 1;
        this.transport.sendInput(this.seq, merged);
        this.sync.applyLocalInput(this.seq, merged);
        this.renderer.effects.emitContinuousFromState(latest);
      }

      if (this.bannerTimer > 0) {
        this.bannerTimer -= FIXED_DT;
        if (this.bannerTimer <= 0) {
          this.bannerText = null;
          if (latest) {
            this.onHudUpdate(buildOnlineHud(latest, null));
          }
        }
      }

      this.renderer.effects.update(FIXED_DT);
      this.accumulator -= FIXED_DT;
    }

    const renderState = this.sync.buildRenderState(now);
    if (renderState) {
      this.renderer.render(renderState, 1);
    }

    this.rafId = requestAnimationFrame(this.frame);
  };
}
