import type { GameState, PlayerState } from './types';
import { GIANT_DEALT_KB_MULT, GIANT_TAKEN_KB_MULT } from './constants';

export interface KnockbackSpec {
  damage: number;
  baseKb: number;
  kbScale: number;
  dirX: number;
  dirY: number;
  hitstop?: number;
  minHitstun?: number;
  ignoreInvuln?: boolean;
}

/**
 * 대난투식 퍼센트(%) 누적 + 넉백 공식:
 * knockback = (attack.baseKb + target.percent * attack.kbScale) * targetResistance
 * 거대화 버섯 상태: 주는 넉백 1.5배, 받는 넉백 저항 GIANT_TAKEN_KB_MULT(0.6)
 */
export function applyKnockback(
  state: GameState,
  attacker: PlayerState | null,
  target: PlayerState,
  spec: KnockbackSpec,
): boolean {
  if (!target.alive) return false;
  if (!spec.ignoreInvuln && target.invulnTimer > 0) return false;

  const dealtMult = attacker && attacker.giantTimer > 0 ? GIANT_DEALT_KB_MULT : 1;
  const targetResistance = target.giantTimer > 0 ? GIANT_TAKEN_KB_MULT : 1;

  target.percent = Math.min(999, target.percent + spec.damage);

  const rawKb = (spec.baseKb + target.percent * spec.kbScale) * dealtMult;
  const knockback = rawKb * targetResistance;

  const len = Math.hypot(spec.dirX, spec.dirY) || 1;
  const nx = spec.dirX / len;
  const ny = spec.dirY / len;

  target.vel.x = nx * knockback;
  target.vel.y = ny * knockback;
  target.grounded = false;
  // 대미지 입으면 점프 횟수 초기화
  target.jumpsLeft = 2;

  // 비눗방울에 갇힌 상태에서 공격받으면 추가 넉백과 함께 즉시 해제
  if (target.bubbledTimer > 0) {
    target.bubbledTimer = 0;
    target.vel.x *= 1.2;
    target.vel.y = Math.min(target.vel.y, -260) * 1.15;
  }

  const hitstun = Math.max(spec.minHitstun ?? 0, Math.min(0.85, 0.1 + knockback / 1900));
  target.hitstunTimer = Math.max(target.hitstunTimer, hitstun);
  target.hitFlashTimer = 0.14;
  target.squashX = 0.72;
  target.squashY = 1.3;

  if (spec.hitstop && spec.hitstop > state.hitstopTimer) {
    state.hitstopTimer = spec.hitstop;
  }

  return true;
}

export function rectsOverlap(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
): boolean {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}
