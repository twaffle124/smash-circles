import type { InputFrame, Platform, PlayerState } from './types';
import {
  AIR_ACCEL,
  AIR_DRAG,
  COYOTE_TIME,
  DOUBLE_JUMP_VELOCITY,
  DROP_THROUGH_DURATION,
  GRAVITY,
  GROUND_ACCEL,
  GROUND_FRICTION,
  HITSTUN_DRAG,
  JUMP_BUFFER_TIME,
  JUMP_VELOCITY,
  MAX_FALL_SPEED,
  MOVE_MAX_SPEED,
} from './constants';

export function getPlayerRadius(player: PlayerState): number {
  return player.baseRadius * player.scale;
}

function approach(current: number, target: number, delta: number): number {
  if (current < target) return Math.min(current + delta, target);
  if (current > target) return Math.max(current - delta, target);
  return target;
}

export function applyPlayerMovement(
  player: PlayerState,
  input: InputFrame,
  dt: number,
): boolean {
  let jumped = false;

  player.prevPos.x = player.pos.x;
  player.prevPos.y = player.pos.y;

  // 스쿼시 & 스트레치 원상 복귀
  player.squashX += (1 - player.squashX) * Math.min(1, dt * 14);
  player.squashY += (1 - player.squashY) * Math.min(1, dt * 14);

  // 타이머 감소
  if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  if (player.hitstunTimer > 0) player.hitstunTimer = Math.max(0, player.hitstunTimer - dt);
  if (player.hitFlashTimer > 0) player.hitFlashTimer = Math.max(0, player.hitFlashTimer - dt);
  if (player.dropThroughTimer > 0) {
    player.dropThroughTimer = Math.max(0, player.dropThroughTimer - dt);
  }
  if (player.slipTimer > 0) player.slipTimer = Math.max(0, player.slipTimer - dt);
  if (player.slowTimer > 0) player.slowTimer = Math.max(0, player.slowTimer - dt);
  if (player.umbrellaTimer > 0) player.umbrellaTimer = Math.max(0, player.umbrellaTimer - dt);
  if (player.rootedTimer > 0) player.rootedTimer = Math.max(0, player.rootedTimer - dt);
  if (player.glueImmuneTimer > 0) player.glueImmuneTimer = Math.max(0, player.glueImmuneTimer - dt);
  if (player.bubbledTimer > 0) {
    player.bubbledTimer = Math.max(0, player.bubbledTimer - dt);
    // 비눗방울 부유 상태: 천천히 위로 떠오름
    player.vel.x *= 0.92;
    player.vel.y = -95;
    player.grounded = false;
    player.pos.x += player.vel.x * dt;
    player.pos.y += player.vel.y * dt;
    if (player.bubbledTimer === 0) {
      player.vel.y = -240;
    }
    return false;
  }

  // 코요테 타임 & 점프 입력 버퍼
  if (player.grounded) {
    player.coyoteTimer = COYOTE_TIME;
  } else if (player.coyoteTimer > 0) {
    player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
  }
  if (input.jumpPressed) {
    player.jumpBufferTimer = JUMP_BUFFER_TIME;
  } else if (player.jumpBufferTimer > 0) {
    player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
  }

  const canControl = player.hitstunTimer <= 0 && player.slipTimer <= 0;
  const speedMult = player.slowTimer > 0 ? 0.7 : 1.0;

  if (canControl) {
    if (input.moveX !== 0) {
      player.facing = input.moveX;
    }

    if (player.rootedTimer > 0) {
      // 딱풀 정지 상태: 수평 이동 멈춤
      player.vel.x = 0;
    } else {
      const accel = player.grounded ? GROUND_ACCEL : AIR_ACCEL;
      const targetVx = input.moveX * MOVE_MAX_SPEED * speedMult;
      if (input.moveX !== 0) {
        // 빠른 속도(넉백 등)를 유지하면서도 같은 방향으로는 제한
        const sameDir = Math.sign(player.vel.x) === input.moveX;
        if (!sameDir || Math.abs(player.vel.x) < MOVE_MAX_SPEED * speedMult) {
          player.vel.x = approach(player.vel.x, targetVx, accel * dt);
        }
      } else {
        const drag = player.grounded ? GROUND_FRICTION : AIR_DRAG;
        player.vel.x = approach(player.vel.x, 0, drag * dt);
      }
    }

    // 아래 방향키 -> 원웨이 발판 하강 (메인 바닥은 무시하지 않음)
    if (input.dropDown && player.grounded && player.pos.y < 520) {
      player.dropThroughTimer = DROP_THROUGH_DURATION;
      player.grounded = false;
      player.coyoteTimer = 0;
      player.pos.y += 3;
      if (player.vel.y < 140) player.vel.y = 140;
    }

    // 점프 / 더블 점프 (코요테 타임 + 점프 입력 버퍼 적용)
    if (player.jumpBufferTimer > 0) {
      const canGroundJump = player.grounded || player.coyoteTimer > 0;
      if (canGroundJump) {
        player.vel.y = JUMP_VELOCITY * speedMult;
        player.grounded = false;
        player.coyoteTimer = 0;
        player.jumpBufferTimer = 0;
        player.jumpsLeft = 1;
        player.squashX = 0.8;
        player.squashY = 1.24;
        jumped = true;
      } else if (player.jumpsLeft > 0) {
        player.vel.y = DOUBLE_JUMP_VELOCITY * speedMult;
        player.grounded = false;
        player.jumpBufferTimer = 0;
        player.jumpsLeft -= 1;
        player.squashX = 0.82;
        player.squashY = 1.2;
        jumped = true;
      }
    }
  } else {
    // 경직/미끄러짐 중 감속
    const drag = player.slipTimer > 0 ? 180 : HITSTUN_DRAG;
    player.vel.x = approach(player.vel.x, 0, drag * dt);
  }

  // 중력
  player.vel.y = Math.min(player.vel.y + GRAVITY * dt, MAX_FALL_SPEED);

  // 위치 적분
  player.pos.x += player.vel.x * dt;
  player.pos.y += player.vel.y * dt;

  return jumped;
}

export function resolvePlayerPlatforms(
  player: PlayerState,
  platforms: Platform[],
): boolean {
  const wasGrounded = player.grounded;
  const r = getPlayerRadius(player);
  const prevBottom = player.prevPos.y + r;
  const currBottom = player.pos.y + r;
  const prevTop = player.prevPos.y - r;
  const currTop = player.pos.y - r;

  player.grounded = false;

  for (const plat of platforms) {
    const withinX = player.pos.x + r * 0.65 > plat.x && player.pos.x - r * 0.65 < plat.x + plat.w;

    if (plat.kind === 'oneway') {
      if (player.dropThroughTimer > 0) continue;
      // 아래에서 위로 통과할 때는 항상 통과, 위에서 내려올 때만 착지
      if (withinX && player.vel.y >= 0 && prevBottom <= plat.y + 7 && currBottom >= plat.y) {
        player.pos.y = plat.y - r;
        player.vel.y = 0;
        player.grounded = true;
        player.coyoteTimer = COYOTE_TIME;
        player.jumpsLeft = 2;
      }
      continue;
    }

    // solid 발판: 상단 착지
    if (withinX && player.vel.y >= 0 && prevBottom <= plat.y + 8 && currBottom >= plat.y) {
      player.pos.y = plat.y - r;
      player.vel.y = 0;
      player.grounded = true;
      player.jumpsLeft = 2;
      continue;
    }

    // solid 발판: 하단 천장 충돌
    if (
      withinX &&
      player.vel.y < 0 &&
      prevTop >= plat.y + plat.h - 8 &&
      currTop <= plat.y + plat.h
    ) {
      player.pos.y = plat.y + plat.h + r;
      player.vel.y = 0;
      continue;
    }

    // solid 발판: 좌/우 측면 벽 충돌
    const withinY = player.pos.y + r * 0.75 > plat.y && player.pos.y - r * 0.75 < plat.y + plat.h;
    if (withinY) {
      const prevRight = player.prevPos.x + r;
      const currRight = player.pos.x + r;
      const prevLeft = player.prevPos.x - r;
      const currLeft = player.pos.x - r;
      if (prevRight <= plat.x + 6 && currRight >= plat.x) {
        player.pos.x = plat.x - r;
        player.vel.x = Math.min(0, player.vel.x);
      } else if (prevLeft >= plat.x + plat.w - 6 && currLeft <= plat.x + plat.w) {
        player.pos.x = plat.x + plat.w + r;
        player.vel.x = Math.max(0, player.vel.x);
      }
    }
  }

  const landed = !wasGrounded && player.grounded;
  if (landed) {
    player.squashX = 1.24;
    player.squashY = 0.78;
  }
  return landed;
}

/**
 * 플레이어 간 가벼운 밀어내기(Soft Collision).
 * 겹쳐 지나가는 허전함을 줄여 근접 난타의 부딪히는 느낌을 살립니다.
 */
export function resolvePlayerSeparation(players: PlayerState[]): void {
  for (let i = 0; i < players.length; i++) {
    const a = players[i];
    if (!a.alive) continue;
    const ra = getPlayerRadius(a);

    for (let j = i + 1; j < players.length; j++) {
      const b = players[j];
      if (!b.alive) continue;
      const rb = getPlayerRadius(b);

      const dx = b.pos.x - a.pos.x;
      const dy = b.pos.y - a.pos.y;
      const dist = Math.hypot(dx, dy);
      const minDist = (ra + rb) * 0.92;

      if (dist >= minDist) continue;

      const nx = dist > 0.001 ? dx / dist : i % 2 === 0 ? 1 : -1;
      const ny = dist > 0.001 ? dy / dist : 0;
      const overlap = (minDist - dist) * 0.5;

      // 위치 살짝 분리
      a.pos.x -= nx * overlap * 0.65;
      a.pos.y -= ny * overlap * 0.2;
      b.pos.x += nx * overlap * 0.65;
      b.pos.y += ny * overlap * 0.2;

      // 아주 약한 수평 반발력
      const push = 18;
      a.vel.x -= nx * push;
      b.vel.x += nx * push;
    }
  }
}

export function updatePlayerAnimState(player: PlayerState, dt: number): void {
  player.animTime += dt;
  if (player.slipTimer > 0) {
    player.animState = 'slip';
  } else if (player.hitstunTimer > 0) {
    player.animState = 'hit';
  } else if (player.attackActiveTimer > 0 || player.dryerActive) {
    player.animState = 'attack';
  } else if (!player.grounded) {
    player.animState = player.vel.y < 0 ? 'jump' : 'fall';
  } else if (Math.abs(player.vel.x) > 35) {
    player.animState = 'run';
  } else {
    player.animState = 'idle';
  }
}
