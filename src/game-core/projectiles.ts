import type { GameState } from './types';
import { ATTACK_STATS, BLAST_ZONE, GRAVITY } from './constants';
import { applyKnockback, rectsOverlap } from './combat';
import { getPlayerRadius } from './physics';
import { grantCrateReward } from './items';

export function updateDroppedObjects(state: GameState, dt: number): void {
  for (let i = state.objects.length - 1; i >= 0; i--) {
    const obj = state.objects[i];
    obj.prevPos.x = obj.pos.x;
    obj.prevPos.y = obj.pos.y;
    obj.timer -= dt;
    if (obj.selfGraceTimer > 0) {
      obj.selfGraceTimer = Math.max(0, obj.selfGraceTimer - dt);
    }

    // 블라스트존 이탈 시 제거
    if (
      obj.pos.x < BLAST_ZONE.left ||
      obj.pos.x > BLAST_ZONE.right ||
      obj.pos.y < BLAST_ZONE.top ||
      obj.pos.y > BLAST_ZONE.bottom
    ) {
      state.objects.splice(i, 1);
      continue;
    }

    if (obj.kind === 'slingshot_stone') {
      if (obj.timer <= 0) {
        state.objects.splice(i, 1);
        continue;
      }
      obj.vel.y += 120 * dt;
      obj.pos.x += obj.vel.x * dt;
      obj.pos.y += obj.vel.y * dt;
      obj.rotation += dt * 12;

      // 상자 맞춤
      let hitCrate = false;
      for (let c = state.crates.length - 1; c >= 0; c--) {
        const crate = state.crates[c];
        if (
          rectsOverlap(
            obj.pos.x - obj.radius,
            obj.pos.y - obj.radius,
            obj.radius * 2,
            obj.radius * 2,
            crate.pos.x - crate.w / 2,
            crate.pos.y - crate.h / 2,
            crate.w,
            crate.h,
          )
        ) {
          const owner = state.players.find((p) => p.id === obj.ownerId) ?? null;
          if (owner) grantCrateReward(state, owner, crate);
          state.crates.splice(c, 1);
          state.objects.splice(i, 1);
          hitCrate = true;
          break;
        }
      }
      if (hitCrate) continue;

      // 플레이어 맞춤 (우산 펼친 정면 투사체는 방어)
      let consumed = false;
      for (const target of state.players) {
        if (!target.alive) continue;
        if (target.id === obj.ownerId && obj.selfGraceTimer > 0) continue;
        const tr = getPlayerRadius(target);
        const dist = Math.hypot(target.pos.x - obj.pos.x, target.pos.y - obj.pos.y);
        if (dist <= tr + obj.radius) {
          if (target.umbrellaTimer > 0 && Math.sign(obj.vel.x) === -target.facing) {
            state.events.push({ kind: 'land', x: obj.pos.x, y: obj.pos.y });
            state.objects.splice(i, 1);
            consumed = true;
            break;
          }
          const owner = state.players.find((p) => p.id === obj.ownerId) ?? null;
          const dirX = Math.sign(obj.vel.x) || 1;
          const hit = applyKnockback(state, owner, target, {
            damage: ATTACK_STATS.slingshot.damage,
            baseKb: ATTACK_STATS.slingshot.baseKb,
            kbScale: ATTACK_STATS.slingshot.kbScale,
            dirX: dirX * Math.cos(ATTACK_STATS.slingshot.angleRad),
            dirY: Math.sin(ATTACK_STATS.slingshot.angleRad),
            hitstop: 0.03,
          });
          if (hit) {
            state.events.push({ kind: 'slingshot_hit', x: obj.pos.x, y: obj.pos.y });
            state.objects.splice(i, 1);
            consumed = true;
            break;
          }
        }
      }
      if (consumed) continue;
    } else if (obj.kind === 'water') {
      if (obj.timer <= 0) {
        state.objects.splice(i, 1);
        continue;
      }
      obj.vel.y += 180 * dt;
      obj.pos.x += obj.vel.x * dt;
      obj.pos.y += obj.vel.y * dt;

      let consumed = false;
      for (const target of state.players) {
        if (!target.alive) continue;
        if (target.id === obj.ownerId && obj.selfGraceTimer > 0) continue;
        const tr = getPlayerRadius(target);
        if (Math.hypot(target.pos.x - obj.pos.x, target.pos.y - obj.pos.y) <= tr + obj.radius) {
          if (target.umbrellaTimer > 0 && Math.sign(obj.vel.x) === -target.facing) {
            state.objects.splice(i, 1);
            consumed = true;
            break;
          }
          const owner = state.players.find((p) => p.id === obj.ownerId) ?? null;
          const dirX = Math.sign(obj.vel.x) || 1;
          const hit = applyKnockback(state, owner, target, {
            damage: ATTACK_STATS.watergun.damage,
            baseKb: ATTACK_STATS.watergun.baseKb,
            kbScale: ATTACK_STATS.watergun.kbScale,
            dirX,
            dirY: -0.15,
          });
          if (hit) {
            target.slowTimer = Math.max(target.slowTimer, ATTACK_STATS.watergun.slowDuration);
            state.events.push({ kind: 'slingshot_hit', x: obj.pos.x, y: obj.pos.y });
            state.objects.splice(i, 1);
            consumed = true;
            break;
          }
        }
      }
      if (consumed) continue;
    } else if (obj.kind === 'bubble') {
      if (obj.timer <= 0) {
        state.objects.splice(i, 1);
        continue;
      }
      obj.pos.x += obj.vel.x * dt;
      obj.pos.y += (obj.vel.y + Math.sin(obj.timer * 5) * 28) * dt;

      let consumed = false;
      for (const target of state.players) {
        if (!target.alive) continue;
        if (target.id === obj.ownerId && obj.selfGraceTimer > 0) continue;
        const tr = getPlayerRadius(target);
        if (Math.hypot(target.pos.x - obj.pos.x, target.pos.y - obj.pos.y) <= tr + obj.radius) {
          if (target.umbrellaTimer > 0 && Math.sign(obj.vel.x) === -target.facing) {
            state.objects.splice(i, 1);
            consumed = true;
            break;
          }
          target.bubbledTimer = ATTACK_STATS.bubble.trapDuration;
          state.events.push({ kind: 'slingshot_fire', x: obj.pos.x, y: obj.pos.y });
          state.objects.splice(i, 1);
          consumed = true;
          break;
        }
      }
      if (consumed) continue;
    } else if (obj.kind === 'glue') {
      if (obj.timer <= 0) {
        state.objects.splice(i, 1);
        continue;
      }
      if (!obj.grounded) {
        obj.vel.y += GRAVITY * dt;
        obj.pos.y += obj.vel.y * dt;
        for (const plat of state.platforms) {
          const withinX = obj.pos.x + 16 > plat.x && obj.pos.x - 16 < plat.x + plat.w;
          if (withinX && obj.prevPos.y <= plat.y + 8 && obj.pos.y >= plat.y) {
            obj.pos.y = plat.y - 3;
            obj.vel.y = 0;
            obj.grounded = true;
            break;
          }
        }
      }
      for (const target of state.players) {
        if (!target.alive) continue;
        if (target.id === obj.ownerId && obj.selfGraceTimer > 0) continue;
        if (target.glueImmuneTimer > 0) continue;
        const tr = getPlayerRadius(target);
        if (
          Math.abs(target.pos.x - obj.pos.x) <= obj.radius &&
          Math.abs(target.pos.y + tr - obj.pos.y) <= 22
        ) {
          target.rootedTimer = ATTACK_STATS.glue.rootDuration;
          target.glueImmuneTimer = ATTACK_STATS.glue.retriggerCooldown;
          target.vel.x = 0;
        }
      }
    } else if (obj.kind === 'banana_trap') {
      if (obj.timer <= 0) {
        state.objects.splice(i, 1);
        continue;
      }

      if (!obj.grounded) {
        obj.vel.y += GRAVITY * dt;
        obj.pos.x += obj.vel.x * dt;
        obj.pos.y += obj.vel.y * dt;

        const prevBottom = obj.prevPos.y + obj.radius * 0.6;
        const currBottom = obj.pos.y + obj.radius * 0.6;
        for (const plat of state.platforms) {
          const withinX = obj.pos.x + 10 > plat.x && obj.pos.x - 10 < plat.x + plat.w;
          if (withinX && obj.vel.y >= 0 && prevBottom <= plat.y + 8 && currBottom >= plat.y) {
            obj.pos.y = plat.y - obj.radius * 0.6;
            obj.vel.x = 0;
            obj.vel.y = 0;
            obj.grounded = true;
            break;
          }
        }
      }

      // 밟힘 판정 (자해 유예 적용)
      for (const target of state.players) {
        if (!target.alive) continue;
        if (target.id === obj.ownerId && obj.selfGraceTimer > 0) continue;
        const tr = getPlayerRadius(target);
        const dist = Math.hypot(target.pos.x - obj.pos.x, target.pos.y + tr * 0.45 - obj.pos.y);
        if (dist <= tr * 0.9 + obj.radius * 0.8) {
          const owner = state.players.find((p) => p.id === obj.ownerId) ?? null;
          // 반대 방향으로 미끄러짐 (표정은 무표정 유지)
          const slideDir = -target.facing;
          const hit = applyKnockback(state, owner, target, {
            damage: ATTACK_STATS.banana.damage,
            baseKb: ATTACK_STATS.banana.baseKb,
            kbScale: ATTACK_STATS.banana.kbScale,
            dirX: slideDir * 0.92,
            dirY: -0.38,
            minHitstun: 0.35,
          });
          if (hit) {
            target.slipTimer = ATTACK_STATS.banana.slipDuration;
            state.events.push({ kind: 'banana_slip', x: obj.pos.x, y: obj.pos.y });
            state.objects.splice(i, 1);
            break;
          }
        }
      }
    } else if (obj.kind === 'time_bomb') {
      // 물리 이동 & 바운스
      obj.vel.y += GRAVITY * dt;
      obj.pos.x += obj.vel.x * dt;
      obj.pos.y += obj.vel.y * dt;
      obj.rotation += obj.vel.x * dt * 0.025;

      const prevBottom = obj.prevPos.y + obj.radius;
      const currBottom = obj.pos.y + obj.radius;
      for (const plat of state.platforms) {
        const withinX = obj.pos.x + obj.radius * 0.7 > plat.x && obj.pos.x - obj.radius * 0.7 < plat.x + plat.w;
        if (withinX && obj.vel.y >= 0 && prevBottom <= plat.y + 10 && currBottom >= plat.y) {
          obj.pos.y = plat.y - obj.radius;
          obj.vel.y = -obj.vel.y * 0.48;
          if (Math.abs(obj.vel.y) < 70) obj.vel.y = 0;
          obj.vel.x *= 0.76;
          obj.grounded = true;
          break;
        }
      }

      if (obj.timer <= 0) {
        // 방사형 폭발!
        const owner = state.players.find((p) => p.id === obj.ownerId) ?? null;
        for (const target of state.players) {
          if (!target.alive) continue;
          const dx = target.pos.x - obj.pos.x;
          const dy = target.pos.y - obj.pos.y;
          const dist = Math.hypot(dx, dy);
          if (dist <= ATTACK_STATS.bomb.blastRadius + getPlayerRadius(target)) {
            const nx = dist > 1 ? dx / dist : 0;
            const ny = dist > 1 ? dy / dist - 0.35 : -1;
            applyKnockback(state, owner, target, {
              damage: ATTACK_STATS.bomb.damage,
              baseKb: ATTACK_STATS.bomb.baseKb,
              kbScale: ATTACK_STATS.bomb.kbScale,
              dirX: nx,
              dirY: ny,
              hitstop: ATTACK_STATS.bomb.hitstop,
            });
          }
        }
        state.events.push({
          kind: 'bomb_explode',
          x: obj.pos.x,
          y: obj.pos.y,
          intensity: 2.0,
        });
        state.objects.splice(i, 1);
      }
    }
  }
}
