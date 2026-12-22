import type { GameMode, GameState, InputFrame } from '../game-core/types';
import { FIXED_DT, MAX_FRAME_DT } from '../game-core/constants';
import { createInitialState } from '../game-core/init';
import { stepGame } from '../game-core/step';
import { computeAiInput } from '../game-core/ai';
import { CanvasRenderer } from './renderer/canvasRenderer';
import { KeyboardInput } from './input/keyboardInput';
import { TouchInputState, mergeInputs } from './input/touchInput';
import { sfx } from './audio/sfx';

export interface HudPlayerSnapshot {
  id: string;
  name: string;
  color: string;
  accentColor: string;
  percent: number;
  stocks: number;
  weaponType: string | null;
  weaponAmmo: number;
  weaponMaxAmmo: number;
  itemType: string | null;
  giant: boolean;
}

export interface HudSnapshot {
  phase: GameState['phase'];
  elapsedSeconds: number;
  winnerId: string | null;
  winnerName: string | null;
  banner: string | null;
  players: HudPlayerSnapshot[];
}

function buildHudSnapshot(state: GameState, banner: string | null): HudSnapshot {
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
      weaponAmmo: p.weapon ? (p.weapon.type === 'dryer' ? p.weapon.ammo : p.weapon.ammo) : 0,
      weaponMaxAmmo: p.weapon ? p.weapon.maxAmmo : 0,
      itemType: p.item,
      giant: p.giantTimer > 0,
    })),
  };
}

function hudEqual(a: HudSnapshot | null, b: HudSnapshot): boolean {
  if (!a) return false;
  if (
    a.phase !== b.phase ||
    a.elapsedSeconds !== b.elapsedSeconds ||
    a.winnerId !== b.winnerId ||
    a.banner !== b.banner
  ) {
    return false;
  }
  if (a.players.length !== b.players.length) return false;
  for (let i = 0; i < a.players.length; i++) {
    const pa = a.players[i];
    const pb = b.players[i];
    if (
      pa.percent !== pb.percent ||
      pa.stocks !== pb.stocks ||
      pa.weaponType !== pb.weaponType ||
      pa.weaponAmmo !== pb.weaponAmmo ||
      pa.itemType !== pb.itemType ||
      pa.giant !== pb.giant
    ) {
      return false;
    }
  }
  return true;
}

export class GameController {
  private state: GameState;
  private renderer: CanvasRenderer;
  private keyboard = new KeyboardInput();
  readonly touch = new TouchInputState();
  private rafId: number | null = null;
  private lastTime = 0;
  private accumulator = 0;
  private pausedByOrientation = false;
  private bannerText: string | null = '시작!';
  private bannerTimer = 0.85;
  private lastHud: HudSnapshot | null = null;
  private localSlots: ReadonlyArray<'p1' | 'p2' | 'p3' | 'p4'>;
  private nameMap?: Partial<Record<string, string>>;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  constructor(
    canvas: HTMLCanvasElement,
    mode: GameMode,
    onHudUpdate: (snapshot: HudSnapshot) => void,
    localSlots: ReadonlyArray<'p1' | 'p2' | 'p3' | 'p4'> = ['p1', 'p2'],
    nameMap?: Partial<Record<string, string>>,
  ) {
    this.renderer = new CanvasRenderer(canvas);
    this.localSlots = localSlots;
    this.nameMap = nameMap;
    this.state = createInitialState(
      mode,
      Math.floor(Math.random() * 0xffffffff),
      localSlots,
      nameMap,
    );
    this.onHudUpdate = onHudUpdate;
  }

  start(): void {
    this.keyboard.attach();
    this.resize();
    this.emitHud();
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

  restart(mode?: GameMode): void {
    const nextMode = mode ?? this.state.mode;
    this.state = createInitialState(
      nextMode,
      Math.floor(Math.random() * 0xffffffff),
      this.localSlots,
      this.nameMap,
    );
    this.renderer.effects.clear();
    this.touch.clearAll();
    this.accumulator = 0;
    this.bannerText = '시작!';
    this.bannerTimer = 0.85;
    this.lastHud = null;
    if (this.pausedByOrientation) {
      this.state.phase = 'paused';
    }
    this.emitHud();
  }

  setOrientationPaused(paused: boolean): void {
    this.pausedByOrientation = paused;
    if (this.state.phase === 'ended') return;
    this.state.phase = paused ? 'paused' : 'playing';
    this.touch.clearAll();
    this.emitHud();
  }

  resize(): void {
    this.renderer.resize(window.innerWidth, window.innerHeight);
  }

  private emitHud(): void {
    const snap = buildHudSnapshot(this.state, this.bannerText);
    if (!hudEqual(this.lastHud, snap)) {
      this.lastHud = snap;
      this.onHudUpdate(snap);
    }
  }

  private frame = (now: number): void => {
    const rawDt = Math.min(MAX_FRAME_DT, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (this.state.phase === 'playing') {
      this.accumulator += rawDt;
      while (this.accumulator >= FIXED_DT) {
        const p1Kb = this.keyboard.sample('p1', this.state.tick);
        const p1Touch = this.touch.sample(this.state.tick);
        const p1Input = mergeInputs(p1Kb, p1Touch);

        const inputs: Record<string, InputFrame> = { p1: p1Input };
        for (const p of this.state.players) {
          if (p.id === 'p1') continue;
          inputs[p.id] =
            this.state.mode === 'ai'
              ? computeAiInput(this.state, p.id)
              : this.keyboard.sample('p2', this.state.tick);
        }

        stepGame(this.state, inputs, FIXED_DT);

        if (this.state.events.length > 0) {
          this.renderer.effects.handleEvents(this.state.events);
          sfx.playEvents(this.state.events);
          const elim = this.state.events.find((ev) => ev.kind === 'ko' && ev.eliminated);
          if (elim) {
            this.bannerText = `${elim.playerName || '플레이어'} 탈락!`;
            this.bannerTimer = 1.2;
          }
        }

        if (this.bannerTimer > 0) {
          this.bannerTimer -= FIXED_DT;
          if (this.bannerTimer <= 0) {
            this.bannerText = null;
          }
        }

        this.renderer.effects.emitContinuousFromState(this.state);
        this.renderer.effects.update(FIXED_DT);
        this.accumulator -= FIXED_DT;
      }
      this.emitHud();
    } else if (this.state.phase === 'ended') {
      // 경기 종료 후에도 카메라 흔들림/파티클이 자연스럽게 멈추도록 업데이트
      this.renderer.effects.update(rawDt);
    }

    const alpha = this.state.phase === 'playing' ? this.accumulator / FIXED_DT : 1;
    this.renderer.render(this.state, alpha);
    this.rafId = requestAnimationFrame(this.frame);
  };
}
