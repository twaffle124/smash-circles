import type { PlayerState } from '../../game-core/types';
import { INK_COLOR } from '../../game-core/constants';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * 무표정(•_•) 감자/콩알 캐릭터 그리기
 */
export function drawPlayer(
  ctx: CanvasRenderingContext2D,
  player: PlayerState,
  alpha: number,
): void {
  if (!player.alive) return;

  // 리스폰 무적 깜빡임
  if (player.invulnTimer > 0 && Math.floor(player.invulnTimer * 14) % 2 === 0) {
    return;
  }

  const x = lerp(player.prevPos.x, player.pos.x, alpha);
  const y = lerp(player.prevPos.y, player.pos.y, alpha);
  const r = player.baseRadius * player.scale;

  ctx.save();
  ctx.translate(x, y);

  // 걷기/미끄러짐 미세 기울기
  let tilt = 0;
  if (player.animState === 'run') {
    tilt = Math.sin(player.animTime * 16) * 0.1;
  } else if (player.animState === 'slip') {
    tilt = -player.facing * 0.95;
  } else if (player.animState === 'hit') {
    tilt = -player.facing * 0.25;
  }
  ctx.rotate(tilt);

  // 거대화 상태 약한 아우라 링
  if (player.giantTimer > 0) {
    ctx.save();
    ctx.strokeStyle = player.accentColor;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, r + 9 + Math.sin(player.animTime * 12) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.scale(player.squashX, player.squashY);

  // 그림자(바닥에 가까울 때만)
  if (player.grounded) {
    ctx.save();
    ctx.fillStyle = 'rgba(31, 30, 27, 0.14)';
    ctx.beginPath();
    ctx.ellipse(0, r + 1, r * 0.85, r * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 감자/콩알 -> 완벽한 원형 몸통
  const bodyW = r;
  const bodyH = r;

  ctx.beginPath();
  ctx.ellipse(0, 0, bodyW, bodyH, 0, 0, Math.PI * 2);
  ctx.fillStyle = player.hitFlashTimer > 0 ? '#FFFFFF' : player.color;
  ctx.fill();

  // 손그림 느낌 검정 외곽선 (거대화 시에도 뭉개지지 않게 두께 보정)
  const strokeW = 2.8 + (player.scale - 1) * 1.1;
  ctx.lineWidth = strokeW;
  ctx.strokeStyle = INK_COLOR;
  ctx.stroke();

  // 상단 포인트 머리띠/콩 껍질 느낌 (1P 하늘 / 2P 코랄 강조)
  ctx.beginPath();
  ctx.arc(0, -bodyH * 0.18, bodyW * 0.62, Math.PI * 1.15, Math.PI * 1.85);
  ctx.strokeStyle = player.hitFlashTimer > 0 ? '#FFFFFF' : player.accentColor;
  ctx.lineWidth = Math.max(3.0, strokeW * 1.08);
  ctx.lineCap = 'round';
  ctx.stroke();

  // 무표정(•_•) 얼굴 (바라보는 방향으로 약간 오프셋)
  const faceX = player.facing * r * 0.18;
  const faceY = -r * 0.08;
  const eyeGap = r * 0.28;
  const eyeR = Math.max(2.4, r * 0.1);

  ctx.fillStyle = INK_COLOR;
  ctx.beginPath();
  ctx.arc(faceX - eyeGap, faceY, eyeR, 0, Math.PI * 2);
  ctx.arc(faceX + eyeGap, faceY, eyeR, 0, Math.PI * 2);
  ctx.fill();

  // 무표정 입 (짧은 일자선)
  ctx.strokeStyle = INK_COLOR;
  ctx.lineWidth = Math.max(2, r * 0.09);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(faceX - r * 0.12, faceY + r * 0.2);
  ctx.lineTo(faceX + r * 0.12, faceY + r * 0.2);
  ctx.stroke();

  // 다리 (단순 두 점선)
  const footSwing = player.animState === 'run' ? Math.sin(player.animTime * 18) * 6 : 0;
  ctx.strokeStyle = INK_COLOR;
  ctx.lineWidth = Math.max(2.4, r * 0.12);
  ctx.beginPath();
  ctx.moveTo(-r * 0.3 + footSwing * 0.5, bodyH * 0.82);
  ctx.lineTo(-r * 0.3 + footSwing, bodyH * 1.02);
  ctx.moveTo(r * 0.3 - footSwing * 0.5, bodyH * 0.82);
  ctx.lineTo(r * 0.3 - footSwing, bodyH * 1.02);
  ctx.stroke();

  // 무기/공격 비주얼
  drawHeldWeaponOrAttack(ctx, player, r);

  // 우산 방어막 (정면: 실제 우산 모양 — 돔 캐노피 + 살대 + 손잡이)
  if (player.umbrellaTimer > 0) {
    const dir = player.facing;
    ctx.save();
    ctx.translate(dir * (r + 12), 0);
    // 우산 손잡이/막대
    ctx.strokeStyle = '#6E4F35';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-dir * 18, 2);
    ctx.lineTo(dir * 6, 0);
    ctx.stroke();
    // 우산 갓 (정면 향해 펼친 돔)
    ctx.fillStyle = '#8EC5E8';
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    if (dir === 1) {
      ctx.arc(-4, 0, r * 0.92, -Math.PI * 0.5, Math.PI * 0.5);
    } else {
      ctx.arc(4, 0, r * 0.92, Math.PI * 0.5, Math.PI * 1.5);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 우산 꼭지
    ctx.beginPath();
    ctx.moveTo(dir * (r * 0.92 - 4), 0);
    ctx.lineTo(dir * (r * 0.92 + 4), 0);
    ctx.stroke();
    ctx.restore();
  }

  // 상태 표시: 감속(물방울), 딱풀(발밑 노란 자국), 비눗방울(투명 원)
  if (player.slowTimer > 0) {
    ctx.save();
    ctx.fillStyle = '#5BA3D0';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.arc(i * 12, -r - 4 + ((player.animTime * 40 + i * 7) % 10), 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  if (player.rootedTimer > 0) {
    ctx.save();
    ctx.fillStyle = 'rgba(244, 218, 107, 0.85)';
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, r + 1, r * 0.95, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  if (player.bubbledTimer > 0) {
    ctx.save();
    ctx.fillStyle = 'rgba(142, 197, 232, 0.28)';
    ctx.strokeStyle = '#5BA3D0';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.arc(-r * 0.45, -r * 0.5, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();

  // 머리 위 작은 P1/P2 라벨
  ctx.save();
  ctx.font = '700 12px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = player.accentColor;
  ctx.fillText(player.name, x, y - r - 12);
  ctx.restore();
}

function drawHeldWeaponOrAttack(
  ctx: CanvasRenderingContext2D,
  player: PlayerState,
  r: number,
): void {
  const dir = player.facing;

  // 기본 주먹질 이펙트 + 방향(상/하/좌/우) 스윙 궤적
  if (player.attackActiveTimer > 0 && player.attackKind === 'punch') {
    const aimY = player.attackAimY ?? 0;
    const px = aimY === 0 ? dir * (r + 18) : 0;
    const py = aimY * (r + 18);
    ctx.save();
    ctx.strokeStyle = 'rgba(31, 30, 27, 0.32)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (aimY === -1) {
      ctx.arc(0, 0, r + 17, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55);
    } else if (aimY === 1) {
      ctx.arc(0, 0, r + 17, Math.PI / 2 - 0.55, Math.PI / 2 + 0.55);
    } else {
      ctx.arc(0, 0, r + 17, dir === 1 ? -0.55 : Math.PI - 0.55, dir === 1 ? 0.55 : Math.PI + 0.55);
    }
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = player.color;
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(px, py, r * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    return;
  }

  const wType = player.weapon?.type;
  if (!wType && player.attackKind !== 'bat') return;

  if (wType === 'watergun') {
    ctx.save();
    ctx.translate(dir * (r + 4), 2);
    ctx.fillStyle = '#5BA3D0';
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(dir === 1 ? 0 : -22, -6, 22, 11, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8EC5E8';
    ctx.fillRect(dir === 1 ? 5 : -10, 4, 6, 8);
    ctx.restore();
  } else if (wType === 'broom' || player.attackKind === 'broom') {
    ctx.save();
    const swinging = player.attackActiveTimer > 0 && player.attackKind === 'broom';
    ctx.translate(dir * r * 0.55, 2);
    ctx.rotate(swinging ? dir * 0.35 : dir * -0.45);
    ctx.strokeStyle = '#8C6239';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(dir * 38, 0);
    ctx.stroke();
    ctx.fillStyle = '#E6C27A';
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(dir * 34, -8);
    ctx.lineTo(dir * 52, -11);
    ctx.lineTo(dir * 52, 11);
    ctx.lineTo(dir * 34, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (wType === 'balloon_sword' || player.attackKind === 'balloon_sword') {
    const scale = 1 + player.balloonCharge * 0.32;
    const swinging = player.attackActiveTimer > 0 && player.attackKind === 'balloon_sword';
    ctx.save();
    ctx.translate(dir * r * 0.55, 0);
    ctx.rotate(swinging ? dir * 0.75 : dir * -0.35);
    ctx.scale(scale, scale);
    ctx.fillStyle = player.balloonCharge >= 2 ? '#E05347' : '#F29A8C';
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.roundRect(dir === 1 ? 0 : -38, -7, 38, 14, 7);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (wType === 'bat' || player.attackKind === 'bat') {
    const swinging = player.attackActiveTimer > 0 && player.attackKind === 'bat';
    const aimY = swinging ? player.attackAimY ?? 0 : 0;
    if (swinging) {
      // 홈런 스윙 호(Arc) 궤적 (상/하/좌/우 대응)
      ctx.save();
      ctx.strokeStyle = 'rgba(31, 30, 27, 0.42)';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      if (aimY === -1) {
        ctx.arc(0, -r * 0.3, r + 34, -Math.PI / 2 - 0.9, -Math.PI / 2 + 0.9);
      } else if (aimY === 1) {
        ctx.arc(0, r * 0.3, r + 34, Math.PI / 2 - 0.9, Math.PI / 2 + 0.9);
      } else {
        ctx.arc(
          dir * r * 0.4,
          0,
          r + 34,
          dir === 1 ? -1.05 : Math.PI - 0.85,
          dir === 1 ? 0.85 : Math.PI + 1.05,
        );
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(247, 246, 242, 0.7)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    if (swinging && aimY === -1) {
      ctx.translate(0, -r * 0.5);
      ctx.rotate(-Math.PI / 2);
    } else if (swinging && aimY === 1) {
      ctx.translate(0, r * 0.5);
      ctx.rotate(Math.PI / 2);
    } else {
      ctx.translate(dir * r * 0.6, r * 0.1);
      ctx.rotate(swinging ? dir * 0.95 : dir * -0.5);
    }
    ctx.fillStyle = '#D9B382';
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(aimY !== 0 && swinging ? 0 : dir === 1 ? 0 : -48, -6, 48, 12, 6);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (wType === 'slingshot') {
    ctx.save();
    ctx.translate(dir * (r + 8), 2);
    ctx.strokeStyle = '#7A5438';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(0, 0);
    ctx.moveTo(0, 0);
    ctx.lineTo(dir * 7, -10);
    ctx.moveTo(0, 0);
    ctx.lineTo(-dir * 5, -10);
    ctx.stroke();
    ctx.restore();
  } else if (wType === 'dryer') {
    ctx.save();
    ctx.translate(dir * (r + 6), 0);
    ctx.fillStyle = '#55544E';
    ctx.strokeStyle = INK_COLOR;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(dir === 1 ? 0 : -24, -8, 24, 14, 4);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(dir === 1 ? 4 : -12, 5, 8, 11, 2);
    ctx.fill();
    ctx.stroke();

    // 바람 줄기 표현
    if (player.dryerActive) {
      ctx.strokeStyle = 'rgba(31, 30, 27, 0.35)';
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 10]);
      ctx.lineDashOffset = -player.animTime * 420 * dir;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(dir * 26, i * 16);
        ctx.lineTo(dir * 190, i * 24);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
}
