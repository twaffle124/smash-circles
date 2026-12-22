import type {
  CrateState,
  GameState,
  InputFrame,
  ItemType,
  PlayerState,
  WeaponType,
} from './types';
import {
  ATTACK_STATS,
  CRATE_FALL_SPEED,
  CRATE_HEIGHT,
  CRATE_MAX_COUNT,
  CRATE_MAX_INTERVAL,
  CRATE_MIN_INTERVAL,
  CRATE_TTL,
  CRATE_WIDTH,
  GIANT_DURATION,
  GIANT_SCALE,
  WORLD_WIDTH,
} from './constants';
import { nextRandom, randomRange } from './rng';
import { applyKnockback, rectsOverlap } from './combat';
import { getPlayerRadius } from './physics';

const WEAPON_POOL: WeaponType[] = [
  'bat',
  'slingshot',
  'dryer',
  'watergun',
  'broom',
  'balloon_sword',
];
const ITEM_POOL: ItemType[] = [
  'banana',
  'bomb',
  'mushroom',
  'umbrella',
  'glue',
  'bubble',
];

export function allocateId(state: GameState, prefix: string): string {
  state.nextEntityId += 1;
  return `${prefix}-${state.nextEntityId}`;
}

export function spawnCrate(state: GameState): void {
  if (state.crates.length >= CRATE_MAX_COUNT) return;
  const isWeapon = nextRandom(state) < 0.55;
  const rewardKind = isWeapon ? 'weapon' : 'item';
  const rewardType = isWeapon
    ? WEAPON_POOL[Math.floor(nextRandom(state) * WEAPON_POOL.length)]
    : ITEM_POOL[Math.floor(nextRandom(state) * ITEM_POOL.length)];

  const x = randomRange(state, 260, WORLD_WIDTH - 260);
  const crate: CrateState = {
    id: allocateId(state, 'crate'),
    pos: { x, y: -40 },
    prevPos: { x, y: -40 },
    vel: { x: 0, y: CRATE_FALL_SPEED },
    w: CRATE_WIDTH,
    h: CRATE_HEIGHT,
    grounded: false,
    rewardKind,
    rewardType,
    ttl: CRATE_TTL,
  };
  state.crates.push(crate);
  state.events.push({ kind: 'crate_spawn', x, y: 20 });
}

export function updateCrates(state: GameState, dt: number): void {
  state.crateSpawnTimer -= dt;
  if (state.crateSpawnTimer <= 0) {
    spawnCrate(state);
    state.crateSpawnTimer = randomRange(state, CRATE_MIN_INTERVAL, CRATE_MAX_INTERVAL);
  }

  for (let i = state.crates.length - 1; i >= 0; i--) {
    const crate = state.crates[i];
    crate.prevPos.x = crate.pos.x;
    crate.prevPos.y = crate.pos.y;
    crate.ttl -= dt;

    if (crate.ttl <= 0) {
      state.crates.splice(i, 1);
      continue;
    }

    if (!crate.grounded) {
      crate.pos.y += crate.vel.y * dt;
      const prevBottom = crate.prevPos.y + crate.h / 2;
      const currBottom = crate.pos.y + crate.h / 2;

      for (const plat of state.platforms) {
        const withinX =
          crate.pos.x + crate.w / 2 > plat.x && crate.pos.x - crate.w / 2 < plat.x + plat.w;
        if (withinX && prevBottom <= plat.y + 8 && currBottom >= plat.y) {
          crate.pos.y = plat.y - crate.h / 2;
          crate.vel.y = 0;
          crate.grounded = true;
          break;
        }
      }
    }

    // 플레이어와 닿으면 즉시 파괴 & 장착 (기존 무기/아이템 교체)
    let picked = false;
    for (const player of state.players) {
      if (!player.alive) continue;
      const r = getPlayerRadius(player);
      if (
        rectsOverlap(
          crate.pos.x - crate.w / 2,
          crate.pos.y - crate.h / 2,
          crate.w,
          crate.h,
          player.pos.x - r,
          player.pos.y - r,
          r * 2,
          r * 2,
        )
      ) {
        grantCrateReward(state, player, crate);
        state.crates.splice(i, 1);
        picked = true;
        break;
      }
    }
    if (picked) continue;
  }
}

export function grantCrateReward(
  state: GameState,
  player: PlayerState,
  crate: CrateState,
): void {
  if (crate.rewardKind === 'weapon') {
    const wType = crate.rewardType as WeaponType;
    if (wType === 'bat') {
      player.weapon = { type: 'bat', ammo: ATTACK_STATS.bat.ammo, maxAmmo: ATTACK_STATS.bat.ammo };
    } else if (wType === 'slingshot') {
      player.weapon = {
        type: 'slingshot',
        ammo: ATTACK_STATS.slingshot.ammo,
        maxAmmo: ATTACK_STATS.slingshot.ammo,
      };
    } else if (wType === 'dryer') {
      player.weapon = {
        type: 'dryer',
        ammo: ATTACK_STATS.dryer.ammoSeconds,
        maxAmmo: ATTACK_STATS.dryer.ammoSeconds,
      };
    } else if (wType === 'watergun') {
      player.weapon = {
        type: 'watergun',
        ammo: ATTACK_STATS.watergun.ammo,
        maxAmmo: ATTACK_STATS.watergun.ammo,
      };
    } else if (wType === 'broom') {
      player.weapon = {
        type: 'broom',
        ammo: ATTACK_STATS.broom.ammo,
        maxAmmo: ATTACK_STATS.broom.ammo,
      };
    } else if (wType === 'balloon_sword') {
      player.weapon = {
        type: 'balloon_sword',
        ammo: 3,
        maxAmmo: 3,
      };
      player.balloonCharge = 0;
    }
  } else {
    player.item = crate.rewardType as ItemType;
  }

  state.events.push({
    kind: 'crate_break',
    x: crate.pos.x,
    y: crate.pos.y,
    color: crate.rewardKind === 'weapon' ? '#1F1E1B' : player.accentColor,
  });
}

function getMeleeBox(
  player: PlayerState,
  range: number,
  height: number,
  aimY: -1 | 0 | 1 = 0,
): { x: number; y: number; w: number; h: number } {
  const r = getPlayerRadius(player);
  const mult = player.giantTimer > 0 ? 1.25 : 1;
  const scaledRange = range * mult;
  const scaledHeight = height * mult;

  if (aimY === -1) {
    return {
      x: player.pos.x - scaledHeight * 0.65,
      y: player.pos.y - r * 0.3 - scaledRange,
      w: scaledHeight * 1.3,
      h: scaledRange,
    };
  }
  if (aimY === 1) {
    return {
      x: player.pos.x - scaledHeight * 0.65,
      y: player.pos.y + r * 0.3,
      w: scaledHeight * 1.3,
      h: scaledRange,
    };
  }

  const x = player.facing === 1 ? player.pos.x + r * 0.3 : player.pos.x - r * 0.3 - scaledRange;
  const y = player.pos.y - scaledHeight / 2;
  return { x, y, w: scaledRange, h: scaledHeight };
}

export function updatePlayerWeaponsAndItems(
  state: GameState,
  player: PlayerState,
  input: InputFrame,
  dt: number,
): void {
  if (!player.alive) return;

  // 거대화 타이머
  if (player.giantTimer > 0) {
    player.giantTimer = Math.max(0, player.giantTimer - dt);
    const targetScale = player.giantTimer > 0 ? GIANT_SCALE : 1.0;
    player.scale += (targetScale - player.scale) * Math.min(1, dt * 10);
  } else if (Math.abs(player.scale - 1.0) > 0.005) {
    player.scale += (1.0 - player.scale) * Math.min(1, dt * 10);
  }

  if (player.attackCooldown > 0) player.attackCooldown = Math.max(0, player.attackCooldown - dt);
  if (player.attackActiveTimer > 0) {
    player.attackActiveTimer = Math.max(0, player.attackActiveTimer - dt);
    if (player.attackActiveTimer === 0) {
      player.attackKind = 'none';
      player.attackHitIds = [];
    }
  }
  if (player.itemCooldown > 0) player.itemCooldown = Math.max(0, player.itemCooldown - dt);

  const canAct = player.hitstunTimer <= 0 && player.slipTimer <= 0;
  player.dryerActive = false;

  // --- 드라이기: attack 홀드 중 지속 바람 ---
  if (canAct && player.weapon?.type === 'dryer' && input.attack) {
    player.dryerActive = true;
    player.attackKind = 'dryer';
    player.weapon.ammo = Math.max(0, player.weapon.ammo - dt);
    player.dryerTickTimer -= dt;

    const box = getMeleeBox(player, ATTACK_STATS.dryer.range, ATTACK_STATS.dryer.height);

    // 상자 파괴 가능
    for (let i = state.crates.length - 1; i >= 0; i--) {
      const crate = state.crates[i];
      if (
        rectsOverlap(
          box.x,
          box.y,
          box.w,
          box.h,
          crate.pos.x - crate.w / 2,
          crate.pos.y - crate.h / 2,
          crate.w,
          crate.h,
        )
      ) {
        grantCrateReward(state, player, crate);
        state.crates.splice(i, 1);
      }
    }

    // 상대 지속 밀어내기 + 0.1초마다 +1% 연타
    const shouldDamage = player.dryerTickTimer <= 0;
    if (shouldDamage) {
      player.dryerTickTimer = ATTACK_STATS.dryer.tickInterval;
      state.events.push({
        kind: 'dryer_blow',
        x: player.pos.x + player.facing * 26,
        y: player.pos.y,
      });
    }

    for (const target of state.players) {
      if (target.id === player.id || !target.alive || target.invulnTimer > 0) continue;
      const tr = getPlayerRadius(target);
      if (rectsOverlap(box.x, box.y, box.w, box.h, target.pos.x - tr, target.pos.y - tr, tr * 2, tr * 2)) {
        target.vel.x += player.facing * ATTACK_STATS.dryer.pushForce * dt;
        if (shouldDamage) {
          applyKnockback(state, player, target, {
            damage: ATTACK_STATS.dryer.damage,
            baseKb: ATTACK_STATS.dryer.baseKb,
            kbScale: ATTACK_STATS.dryer.kbScale,
            dirX: player.facing * Math.cos(ATTACK_STATS.dryer.angleRad),
            dirY: Math.sin(ATTACK_STATS.dryer.angleRad),
            minHitstun: 0.08,
          });
        }
      }
    }

    if (player.weapon.ammo <= 0) {
      player.weapon = null;
      player.dryerActive = false;
      player.attackKind = 'none';
    }
  } else {
    // --- 일반 공격 (주먹 / 방망이 / 새총) ---
    if (canAct && input.attack && player.attackCooldown <= 0) {
      if (player.weapon?.type === 'bat') {
        player.attackKind = 'bat';
        player.attackAimY = input.aimY ?? 0;
        player.attackActiveTimer = ATTACK_STATS.bat.activeTime;
        player.attackCooldown = ATTACK_STATS.bat.cooldown;
        player.attackHitIds = [];
        player.weapon.ammo -= 1;
        state.events.push({ kind: 'punch', x: player.pos.x + player.facing * 35, y: player.pos.y });
        if (player.weapon.ammo <= 0) {
          player.weapon = null;
        }
      } else if (player.weapon?.type === 'watergun') {
        player.attackKind = 'watergun';
        player.attackActiveTimer = 0.08;
        player.attackCooldown = ATTACK_STATS.watergun.cooldown;
        player.weapon.ammo -= 1;
        const r = getPlayerRadius(player);
        state.objects.push({
          id: allocateId(state, 'water'),
          ownerId: player.id,
          kind: 'water',
          pos: { x: player.pos.x + player.facing * (r + 12), y: player.pos.y - 2 },
          prevPos: { x: player.pos.x + player.facing * (r + 12), y: player.pos.y - 2 },
          vel: { x: player.facing * ATTACK_STATS.watergun.speed, y: -18 },
          radius: ATTACK_STATS.watergun.radius,
          timer: ATTACK_STATS.watergun.ttl,
          selfGraceTimer: 0.15,
          grounded: false,
          rotation: 0,
        });
        state.events.push({ kind: 'slingshot_fire', x: player.pos.x + player.facing * (r + 10), y: player.pos.y });
        if (player.weapon.ammo <= 0) {
          player.weapon = null;
        }
      } else if (player.weapon?.type === 'broom') {
        player.attackKind = 'broom';
        player.attackAimY = input.aimY ?? 0;
        player.attackActiveTimer = ATTACK_STATS.broom.activeTime;
        player.attackCooldown = ATTACK_STATS.broom.cooldown;
        player.attackHitIds = [];
        player.weapon.ammo -= 1;
        // 바라보는 방향으로 나가는 대시 공격
        player.vel.x = player.facing * 620;
        player.vel.y = Math.min(player.vel.y, -70);
        state.events.push({ kind: 'punch', x: player.pos.x + player.facing * 42, y: player.pos.y });
        if (player.weapon.ammo <= 0) {
          player.weapon = null;
        }
      } else if (player.weapon?.type === 'balloon_sword') {
        player.attackKind = 'balloon_sword';
        player.attackAimY = input.aimY ?? 0;
        player.attackActiveTimer = ATTACK_STATS.balloon_sword.activeTime;
        player.attackCooldown = ATTACK_STATS.balloon_sword.cooldown;
        player.attackHitIds = [];
        state.events.push({ kind: 'punch', x: player.pos.x + player.facing * 36, y: player.pos.y });
      } else if (player.weapon?.type === 'slingshot') {
        player.attackKind = 'slingshot';
        player.attackActiveTimer = 0.14;
        player.attackCooldown = ATTACK_STATS.slingshot.cooldown;
        player.weapon.ammo -= 1;
        const r = getPlayerRadius(player);
        state.objects.push({
          id: allocateId(state, 'stone'),
          ownerId: player.id,
          kind: 'slingshot_stone',
          pos: { x: player.pos.x + player.facing * (r + 12), y: player.pos.y - 4 },
          prevPos: { x: player.pos.x + player.facing * (r + 12), y: player.pos.y - 4 },
          vel: { x: player.facing * ATTACK_STATS.slingshot.stoneSpeed, y: -35 },
          radius: ATTACK_STATS.slingshot.stoneRadius,
          timer: ATTACK_STATS.slingshot.stoneTtl,
          selfGraceTimer: 0.15,
          grounded: false,
          rotation: 0,
        });
        state.events.push({
          kind: 'slingshot_fire',
          x: player.pos.x + player.facing * (r + 10),
          y: player.pos.y - 4,
        });
        if (player.weapon.ammo <= 0) {
          player.weapon = null;
        }
      } else {
        // 기본 주먹질
        player.attackKind = 'punch';
        player.attackAimY = input.aimY ?? 0;
        player.attackActiveTimer = ATTACK_STATS.punch.activeTime;
        player.attackCooldown = ATTACK_STATS.punch.cooldown;
        player.attackHitIds = [];
        state.events.push({ kind: 'punch', x: player.pos.x + player.facing * 26, y: player.pos.y });
      }
    }

    // 근접 히트박스 판정 (주먹 / 방망이 / 빗자루 / 풍선검)
    if (
      player.attackActiveTimer > 0 &&
      (player.attackKind === 'punch' ||
        player.attackKind === 'bat' ||
        player.attackKind === 'broom' ||
        player.attackKind === 'balloon_sword')
    ) {
      const charge = Math.min(2, Math.max(0, player.balloonCharge));
      const stats =
        player.attackKind === 'bat'
          ? ATTACK_STATS.bat
          : player.attackKind === 'broom'
            ? ATTACK_STATS.broom
            : player.attackKind === 'balloon_sword'
              ? {
                  damage: ATTACK_STATS.balloon_sword.damage[charge],
                  baseKb: ATTACK_STATS.balloon_sword.baseKb[charge],
                  kbScale: ATTACK_STATS.balloon_sword.kbScale[charge],
                  angleRad: -0.45,
                  range: ATTACK_STATS.balloon_sword.range[charge],
                  height: ATTACK_STATS.balloon_sword.height[charge],
                  hitstop: ATTACK_STATS.balloon_sword.hitstop[charge],
                }
              : ATTACK_STATS.punch;
      const aimY: -1 | 0 | 1 = player.attackAimY ?? input.aimY ?? 0;
      const box = getMeleeBox(player, stats.range, stats.height, aimY);

      // 상자 때려서 부수기
      for (let i = state.crates.length - 1; i >= 0; i--) {
        const crate = state.crates[i];
        if (
          rectsOverlap(
            box.x,
            box.y,
            box.w,
            box.h,
            crate.pos.x - crate.w / 2,
            crate.pos.y - crate.h / 2,
            crate.w,
            crate.h,
          )
        ) {
          grantCrateReward(state, player, crate);
          state.crates.splice(i, 1);
        }
      }

      const dirX =
        aimY === -1
          ? player.facing * 0.25
          : aimY === 1
            ? player.facing * 0.3
            : player.facing * Math.cos(stats.angleRad);
      const dirY =
        aimY === -1 ? -0.97 : aimY === 1 ? 0.95 : Math.sin(stats.angleRad);

      for (const target of state.players) {
        if (target.id === player.id || !target.alive) continue;
        if (player.attackHitIds.includes(target.id)) continue;
        const tr = getPlayerRadius(target);
        if (
          rectsOverlap(box.x, box.y, box.w, box.h, target.pos.x - tr, target.pos.y - tr, tr * 2, tr * 2)
        ) {
          const hit = applyKnockback(state, player, target, {
            damage: stats.damage,
            baseKb: stats.baseKb,
            kbScale: stats.kbScale,
            dirX,
            dirY,
            hitstop: stats.hitstop,
          });
          if (hit) {
            player.attackHitIds.push(target.id);
            if (player.attackKind === 'balloon_sword') {
              if (player.balloonCharge >= 2) {
                // 3타째 폭발! 반동 + 무기 소멸
                player.vel.x -= player.facing * ATTACK_STATS.balloon_sword.recoilVx;
                player.balloonCharge = 0;
                player.weapon = null;
                state.events.push({
                  kind: 'bomb_explode',
                  x: (player.pos.x + target.pos.x) / 2,
                  y: (player.pos.y + target.pos.y) / 2,
                  intensity: 1.4,
                });
              } else {
                player.balloonCharge += 1;
                if (player.weapon?.type === 'balloon_sword') {
                  player.weapon.ammo = Math.max(1, 3 - player.balloonCharge);
                }
                state.events.push({
                  kind: 'punch',
                  x: (player.pos.x + target.pos.x) / 2,
                  y: (player.pos.y + target.pos.y) / 2,
                  intensity: 0.9,
                });
              }
            } else {
              state.events.push({
                kind: player.attackKind === 'bat' || player.attackKind === 'broom' ? 'bat_hit' : 'punch',
                x: (player.pos.x + target.pos.x) / 2,
                y: (player.pos.y + target.pos.y) / 2,
                intensity: player.attackKind === 'bat' ? 1.5 : player.attackKind === 'broom' ? 1.3 : 0.7,
              });
            }
          }
        }
      }
    }
  }

  // --- 아이템 사용 (edge 트리거) ---
  const itemEdge = input.useItem && !player.itemPressedPrev;
  player.itemPressedPrev = input.useItem;

  if (canAct && itemEdge && player.item && player.itemCooldown <= 0) {
    const item = player.item;
    player.item = null;
    player.itemCooldown = 0.25;
    const r = getPlayerRadius(player);

    if (item === 'banana') {
      // 앞으로 투사체처럼 던지고 바닥에 닿으면 설치
      state.objects.push({
        id: allocateId(state, 'banana'),
        ownerId: player.id,
        kind: 'banana_trap',
        pos: { x: player.pos.x + player.facing * (r + 8), y: player.pos.y - 6 },
        prevPos: { x: player.pos.x + player.facing * (r + 8), y: player.pos.y - 6 },
        vel: { x: player.facing * ATTACK_STATS.banana.throwVx, y: ATTACK_STATS.banana.throwVy },
        radius: ATTACK_STATS.banana.radius,
        timer: ATTACK_STATS.banana.ttl,
        selfGraceTimer: ATTACK_STATS.banana.selfGrace,
        grounded: false,
        rotation: 0,
      });
      state.events.push({ kind: 'banana_place', x: player.pos.x, y: player.pos.y + r });
    } else if (item === 'umbrella') {
      player.umbrellaTimer = ATTACK_STATS.umbrella.duration;
      state.events.push({ kind: 'mushroom_use', x: player.pos.x, y: player.pos.y });
    } else if (item === 'glue') {
      state.objects.push({
        id: allocateId(state, 'glue'),
        ownerId: player.id,
        kind: 'glue',
        pos: { x: player.pos.x, y: player.pos.y + r - 4 },
        prevPos: { x: player.pos.x, y: player.pos.y + r - 4 },
        vel: { x: 0, y: 0 },
        radius: ATTACK_STATS.glue.radius,
        timer: ATTACK_STATS.glue.ttl,
        selfGraceTimer: ATTACK_STATS.glue.selfGrace,
        grounded: false,
        rotation: 0,
      });
      state.events.push({ kind: 'banana_place', x: player.pos.x, y: player.pos.y + r });
    } else if (item === 'bubble') {
      state.objects.push({
        id: allocateId(state, 'bubble'),
        ownerId: player.id,
        kind: 'bubble',
        pos: { x: player.pos.x + player.facing * (r + 14), y: player.pos.y - 4 },
        prevPos: { x: player.pos.x + player.facing * (r + 14), y: player.pos.y - 4 },
        vel: { x: player.facing * ATTACK_STATS.bubble.speed, y: -18 },
        radius: ATTACK_STATS.bubble.radius,
        timer: ATTACK_STATS.bubble.ttl,
        selfGraceTimer: ATTACK_STATS.bubble.selfGrace,
        grounded: false,
        rotation: 0,
      });
      state.events.push({ kind: 'slingshot_fire', x: player.pos.x + player.facing * (r + 12), y: player.pos.y });
    } else if (item === 'bomb') {
      state.objects.push({
        id: allocateId(state, 'bomb'),
        ownerId: player.id,
        kind: 'time_bomb',
        pos: { x: player.pos.x + player.facing * (r + 8), y: player.pos.y - 10 },
        prevPos: { x: player.pos.x + player.facing * (r + 8), y: player.pos.y - 10 },
        vel: {
          x: player.facing * ATTACK_STATS.bomb.throwVx + player.vel.x * 0.25,
          y: ATTACK_STATS.bomb.throwVy,
        },
        radius: ATTACK_STATS.bomb.radius,
        timer: ATTACK_STATS.bomb.fuse,
        selfGraceTimer: ATTACK_STATS.bomb.selfGrace,
        grounded: false,
        rotation: 0,
      });
      state.events.push({ kind: 'bomb_throw', x: player.pos.x, y: player.pos.y });
    } else if (item === 'mushroom') {
      player.giantTimer = GIANT_DURATION;
      player.squashX = 1.3;
      player.squashY = 1.3;
      state.events.push({ kind: 'mushroom_use', x: player.pos.x, y: player.pos.y });
    }
  }
}
