import type { GameState } from '../../game-core/types';
import {
  BACKGROUND_COLOR,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../../game-core/constants';
import { createStageCache } from './drawStage';
import { drawPlayer } from './drawCharacter';
import { drawCrate, drawCrateWarning, drawDroppedObject } from './drawItems';
import { EffectsManager } from './drawEffects';

export class CanvasRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private stageCache: HTMLCanvasElement | null = null;
  readonly effects = new EffectsManager();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D context');
    }
    this.ctx = ctx;
  }

  resize(width: number, height: number): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.floor(width * dpr));
    this.canvas.height = Math.max(1, Math.floor(height * dpr));
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
  }

  render(state: GameState, alpha: number): void {
    if (!this.stageCache) {
      this.stageCache = createStageCache(state.platforms);
    }

    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;

    // 남는 여백은 웜 오프화이트(#F7F6F2)로 채우기
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = BACKGROUND_COLOR;
    ctx.fillRect(0, 0, cw, ch);

    // 16:9 contain 스케일링
    const scale = Math.min(cw / WORLD_WIDTH, ch / WORLD_HEIGHT);
    const offsetX = (cw - WORLD_WIDTH * scale) / 2;
    const offsetY = (ch - WORLD_HEIGHT * scale) / 2;
    const shake = this.effects.getShakeOffset();

    ctx.save();
    ctx.translate(offsetX + shake.x * scale, offsetY + shake.y * scale);
    ctx.scale(scale, scale);

    // 캐싱된 배경 + 검정 크레파스 스테이지
    ctx.drawImage(this.stageCache, 0, 0);

    // 상자 낙하 경고선/마커
    for (const crate of state.crates) {
      drawCrateWarning(ctx, crate, state.platforms, alpha);
    }

    // 상자
    for (const crate of state.crates) {
      drawCrate(ctx, crate, alpha);
    }

    // 투사체 / 설치 아이템
    for (const obj of state.objects) {
      drawDroppedObject(ctx, obj, alpha);
    }

    // 플레이어
    for (const player of state.players) {
      drawPlayer(ctx, player, alpha);
    }

    // 화면 밖 복귀 인디케이터 (아직 KO 전일 때 가장자리 마커 표시)
    for (const player of state.players) {
      if (!player.alive) continue;
      const px = player.pos.x;
      const py = player.pos.y;
      const r = player.baseRadius * player.scale;
      const outside =
        px < -r * 0.4 ||
        px > WORLD_WIDTH + r * 0.4 ||
        py < -r * 0.4 ||
        py > WORLD_HEIGHT + r * 0.4;
      if (!outside) continue;

      const mx = Math.max(30, Math.min(WORLD_WIDTH - 30, px));
      const my = Math.max(30, Math.min(WORLD_HEIGHT - 30, py));
      const ang = Math.atan2(py - my, px - mx);

      ctx.save();
      ctx.translate(mx, my);
      // 방향 화살표
      ctx.save();
      ctx.rotate(ang);
      ctx.fillStyle = player.accentColor;
      ctx.beginPath();
      ctx.moveTo(22, 0);
      ctx.lineTo(12, -7);
      ctx.lineTo(12, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      // 미니 원형 마커
      ctx.fillStyle = player.color;
      ctx.strokeStyle = '#1F1E1B';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1F1E1B';
      ctx.font = '800 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(player.id.toUpperCase(), 0, 0.5);
      ctx.restore();
    }

    // 타격 파티클/링
    this.effects.draw(ctx);

    ctx.restore();
  }
}
