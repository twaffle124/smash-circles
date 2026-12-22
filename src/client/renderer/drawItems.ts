import type { CrateState, DroppedObject, Platform } from '../../game-core/types';
import { INK_COLOR } from '../../game-core/constants';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * 상자가 떨어지기 전 착지 예정 지점에 얇은 경고선과 마커를 그립니다.
 */
export function drawCrateWarning(
  ctx: CanvasRenderingContext2D,
  crate: CrateState,
  platforms: Platform[],
  alpha: number,
): void {
  if (crate.grounded) return;
  const x = lerp(crate.prevPos.x, crate.pos.x, alpha);
  const y = lerp(crate.prevPos.y, crate.pos.y, alpha);

  let landY: number | null = null;
  for (const plat of platforms) {
    const withinX = x + crate.w / 2 > plat.x && x - crate.w / 2 < plat.x + plat.w;
    if (withinX && plat.y >= y) {
      if (landY === null || plat.y < landY) {
        landY = plat.y;
      }
    }
  }
  if (landY === null) return;

  ctx.save();
  ctx.strokeStyle = 'rgba(31, 30, 27, 0.22)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(x, Math.max(0, y + crate.h / 2));
  ctx.lineTo(x, landY);
  ctx.stroke();
  ctx.setLineDash([]);

  // 착지 지점 얇은 수평 마커
  const dist = Math.max(0, landY - y);
  const markerAlpha = Math.max(0.2, Math.min(0.7, 1 - dist / 650));
  ctx.fillStyle = `rgba(31, 30, 27, ${markerAlpha * 0.35})`;
  ctx.beginPath();
  ctx.ellipse(x, landY - 1, crate.w * 0.48, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawCrate(
  ctx: CanvasRenderingContext2D,
  crate: CrateState,
  alpha: number,
): void {
  const x = lerp(crate.prevPos.x, crate.pos.x, alpha);
  const y = lerp(crate.prevPos.y, crate.pos.y, alpha);
  const hw = crate.w / 2;
  const hh = crate.h / 2;

  ctx.save();
  ctx.translate(x, y);

  // 상자 몸체
  ctx.fillStyle = crate.rewardKind === 'weapon' ? '#E8CFA8' : '#D8E3DC';
  ctx.strokeStyle = INK_COLOR;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, crate.w, crate.h, 5);
  ctx.fill();
  ctx.stroke();

  // 나무 대각선 표시
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-hw + 5, -hh + 5);
  ctx.lineTo(hw - 5, hh - 5);
  ctx.moveTo(hw - 5, -hh + 5);
  ctx.lineTo(-hw + 5, hh - 5);
  ctx.stroke();

  // 중앙 간결한 기호 (W: 무기 / I: 아이템)
  ctx.fillStyle = '#F7F6F2';
  ctx.strokeStyle = INK_COLOR;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = INK_COLOR;
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(crate.rewardKind === 'weapon' ? 'W' : 'I', 0, 1);

  ctx.restore();
}

export function drawDroppedObject(
  ctx: CanvasRenderingContext2D,
  obj: DroppedObject,
  alpha: number,
): void {
  const x = lerp(obj.prevPos.x, obj.pos.x, alpha);
  const y = lerp(obj.prevPos.y, obj.pos.y, alpha);

  // 새총 탄환 잔상(트레일)
  if (obj.kind === 'slingshot_stone') {
    const dir = Math.sign(obj.vel.x) || 1;
    ctx.save();
    for (let i = 1; i <= 3; i++) {
      ctx.fillStyle = `rgba(31, 30, 27, ${0.22 - i * 0.06})`;
      ctx.beginPath();
      ctx.arc(x - dir * i * 11, y - obj.vel.y * 0.012 * i, Math.max(2, obj.radius - i * 2), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(obj.rotation);

  if (obj.kind === 'slingshot_stone') {
    ctx.fillStyle = '#6E6D68';
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, obj.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (obj.kind === 'water') {
    ctx.fillStyle = '#5BA3D0';
    ctx.strokeStyle = '#1F1E1B';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, obj.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (obj.kind === 'bubble') {
    ctx.fillStyle = 'rgba(142, 197, 232, 0.36)';
    ctx.strokeStyle = '#5BA3D0';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, obj.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.arc(-4, -5, 3.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (obj.kind === 'glue') {
    ctx.fillStyle = 'rgba(244, 218, 107, 0.85)';
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, obj.radius, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (obj.kind === 'banana_trap') {
    ctx.fillStyle = '#F2D04E';
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.quadraticCurveTo(14, -4, 15, 9);
    ctx.quadraticCurveTo(4, 2, 0, 4);
    ctx.quadraticCurveTo(-4, 2, -15, 9);
    ctx.quadraticCurveTo(-14, -4, 0, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (obj.kind === 'time_bomb') {
    const urgent = obj.timer < 0.7 && Math.floor(obj.timer * 14) % 2 === 0;
    ctx.fillStyle = urgent ? '#E05347' : '#2C2B27';
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, obj.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 심지
    ctx.beginPath();
    ctx.moveTo(0, -obj.radius);
    ctx.quadraticCurveTo(6, -obj.radius - 8, 10, -obj.radius - 6);
    ctx.strokeStyle = '#7A5438';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // 불꽃
    ctx.fillStyle = '#F29F38';
    ctx.beginPath();
    ctx.arc(10, -obj.radius - 6, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // 남은 초 표시
    ctx.rotate(-obj.rotation);
    ctx.fillStyle = '#F7F6F2';
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(Math.ceil(Math.max(0, obj.timer)).toString(), 0, 1);
  }

  ctx.restore();
}
