import type { GameEvent, GameState } from '../../game-core/types';
import { INK_COLOR, WORLD_HEIGHT, WORLD_WIDTH } from '../../game-core/constants';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  color: string;
  kind: 'dot' | 'ring' | 'scuff';
}

interface KoMarker {
  x: number;
  y: number;
  angle: number;
  color: string;
  life: number;
  maxLife: number;
}

export class EffectsManager {
  private particles: Particle[] = [];
  private koMarkers: KoMarker[] = [];
  shakeMag = 0;
  private randSeed = 1337;

  private rand(): number {
    this.randSeed = (Math.imul(this.randSeed, 1664525) + 1013904223) >>> 0;
    return this.randSeed / 4294967296;
  }

  clear(): void {
    this.particles.length = 0;
    this.koMarkers.length = 0;
    this.shakeMag = 0;
  }

  handleEvents(events: GameEvent[]): void {
    for (const ev of events) {
      if (ev.kind === 'punch' || ev.kind === 'slingshot_hit') {
        this.spawnBurst(ev.x, ev.y, 8, INK_COLOR, 200);
        this.shakeMag = Math.max(this.shakeMag, (ev.intensity ?? 0.5) * 4.5);
      } else if (ev.kind === 'bat_hit') {
        this.spawnBurst(ev.x, ev.y, 18, INK_COLOR, 390);
        this.particles.push({
          x: ev.x,
          y: ev.y,
          vx: 0,
          vy: 0,
          radius: 18,
          life: 0.3,
          maxLife: 0.3,
          color: INK_COLOR,
          kind: 'ring',
        });
        this.shakeMag = Math.max(this.shakeMag, 12);
      } else if (ev.kind === 'bomb_explode') {
        this.spawnBurst(ev.x, ev.y, 28, '#E05347', 480);
        this.spawnBurst(ev.x, ev.y, 18, '#F2C14E', 350);
        this.particles.push({
          x: ev.x,
          y: ev.y,
          vx: 0,
          vy: 0,
          radius: 28,
          life: 0.38,
          maxLife: 0.38,
          color: '#E05347',
          kind: 'ring',
        });
        this.shakeMag = Math.max(this.shakeMag, 17);
      } else if (ev.kind === 'banana_slip') {
        // 바나나 미끄러짐 자국(스커프)
        for (let i = 0; i < 6; i++) {
          this.particles.push({
            x: ev.x + (i - 2.5) * 9,
            y: ev.y + 4,
            vx: 0,
            vy: 0,
            radius: 6 + this.rand() * 3,
            life: 0.75,
            maxLife: 0.75,
            color: 'rgba(130, 118, 86, 0.45)',
            kind: 'scuff',
          });
        }
        this.spawnBurst(ev.x, ev.y, 7, '#F2D04E', 170);
      } else if (ev.kind === 'ko') {
        const clampedX = Math.max(46, Math.min(WORLD_WIDTH - 46, ev.x));
        const clampedY = Math.max(46, Math.min(WORLD_HEIGHT - 46, ev.y));
        const angle = Math.atan2(ev.y - WORLD_HEIGHT / 2, ev.x - WORLD_WIDTH / 2);

        this.koMarkers.push({
          x: clampedX,
          y: clampedY,
          angle,
          color: ev.color ?? INK_COLOR,
          life: 0.9,
          maxLife: 0.9,
        });

        this.spawnBurst(clampedX, clampedY, 30, ev.color ?? INK_COLOR, 540);
        this.shakeMag = Math.max(this.shakeMag, 15);
      } else if (ev.kind === 'crate_break') {
        this.spawnBurst(ev.x, ev.y, 12, '#BFA27A', 220);
      } else if (ev.kind === 'land' || ev.kind === 'jump') {
        this.spawnBurst(ev.x, ev.y, 4, 'rgba(31,30,27,0.32)', 90);
      }
    }
  }

  /**
   * 드라이기 홀드 중 바람 입자 생성 (렌더러/이펙트 전용)
   */
  emitContinuousFromState(state: GameState): void {
    for (const p of state.players) {
      if (!p.alive || !p.dryerActive) continue;
      const r = p.baseRadius * p.scale;
      this.particles.push({
        x: p.pos.x + p.facing * (r + 22),
        y: p.pos.y + (this.rand() - 0.5) * 34,
        vx: p.facing * (480 + this.rand() * 200),
        vy: (this.rand() - 0.5) * 65,
        radius: 2.5 + this.rand() * 3.5,
        life: 0.24 + this.rand() * 0.12,
        maxLife: 0.36,
        color: 'rgba(31, 30, 27, 0.28)',
        kind: 'dot',
      });
    }
  }

  private spawnBurst(x: number, y: number, count: number, color: string, speed: number): void {
    for (let i = 0; i < count; i++) {
      const ang = this.rand() * Math.PI * 2;
      const spd = (0.35 + this.rand() * 0.8) * speed;
      const life = 0.2 + this.rand() * 0.28;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        radius: 3 + this.rand() * 5,
        life,
        maxLife: life,
        color,
        kind: 'dot',
      });
    }
  }

  update(dt: number): void {
    if (this.shakeMag > 0.1) {
      this.shakeMag *= Math.pow(0.001, dt);
    } else {
      this.shakeMag = 0;
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.kind === 'dot') {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.92;
        p.vy *= 0.92;
      } else if (p.kind === 'ring') {
        p.radius += 340 * dt;
      }
    }

    for (let i = this.koMarkers.length - 1; i >= 0; i--) {
      this.koMarkers[i].life -= dt;
      if (this.koMarkers[i].life <= 0) {
        this.koMarkers.splice(i, 1);
      }
    }
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 4 * alpha + 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'scuff') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, p.radius * 1.4, 2.6, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius * (0.4 + 0.6 * alpha), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // KO 방향 표시 마커
    for (const m of this.koMarkers) {
      const alpha = Math.max(0, m.life / m.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(m.x, m.y);
      ctx.rotate(m.angle);
      ctx.fillStyle = m.color;
      ctx.strokeStyle = INK_COLOR;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(26, 0);
      ctx.lineTo(-10, -18);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-10, 18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  getShakeOffset(): { x: number; y: number } {
    if (this.shakeMag <= 0) return { x: 0, y: 0 };
    return {
      x: (this.rand() - 0.5) * this.shakeMag * 2,
      y: (this.rand() - 0.5) * this.shakeMag * 2,
    };
  }
}
