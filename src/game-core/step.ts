import type { GameState, InputFrame } from './types';
import {
  BLAST_ZONE,
  KO_HITSTOP,
  RESPAWN_DELAY,
  RESPAWN_INVULN,
  RESPAWN_POS,
} from './constants';
import {
  applyPlayerMovement,
  resolvePlayerPlatforms,
  resolvePlayerSeparation,
  updatePlayerAnimState,
} from './physics';
import { updateCrates, updatePlayerWeaponsAndItems } from './items';
import { updateDroppedObjects } from './projectiles';

const EMPTY_INPUT: InputFrame = {
  tick: 0,
  moveX: 0,
  jump: false,
  jumpPressed: false,
  dropDown: false,
  attack: false,
  useItem: false,
};

function isOutsideBlastZone(x: number, y: number): boolean {
  return (
    x < BLAST_ZONE.left ||
    x > BLAST_ZONE.right ||
    y < BLAST_ZONE.top ||
    y > BLAST_ZONE.bottom
  );
}

/**
 * 단일 고정 타임스텝 시뮬레이션 함수.
 * 추후 서버(PartyKit / WebSocket)에서 그대로 import해 실행할 수 있습니다.
 */
export function stepGame(
  state: GameState,
  inputs: Record<string, InputFrame>,
  dt: number,
): void {
  state.events.length = 0;

  if (state.phase !== 'playing') return;

  // 히트스톱 (타격 시 짧은 정지 프레임)
  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  state.tick += 1;
  state.elapsedTime += dt;

  // 1) 플레이어 이동 & 플랫폼 충돌
  for (const player of state.players) {
    if (!player.alive) {
      if (player.stocks > 0) {
        player.respawnTimer -= dt;
        if (player.respawnTimer <= 0) {
          player.alive = true;
          player.pos.x = RESPAWN_POS.x;
          player.pos.y = RESPAWN_POS.y;
          player.prevPos.x = RESPAWN_POS.x;
          player.prevPos.y = RESPAWN_POS.y;
          player.vel.x = 0;
          player.vel.y = 0;
          player.percent = 0;
          player.scale = 1;
          player.giantTimer = 0;
          player.hitstunTimer = 0;
          player.slipTimer = 0;
          player.slowTimer = 0;
          player.umbrellaTimer = 0;
          player.rootedTimer = 0;
          player.bubbledTimer = 0;
          player.glueImmuneTimer = 0;
          player.balloonCharge = 0;
          player.weapon = null;
          player.item = null;
          player.jumpsLeft = 2;
          player.coyoteTimer = 0;
          player.jumpBufferTimer = 0;
          player.invulnTimer = RESPAWN_INVULN;
          player.grounded = false;
        }
      }
      continue;
    }

    const input = inputs[player.id] ?? EMPTY_INPUT;
    const jumped = applyPlayerMovement(player, input, dt);
    if (jumped) {
      state.events.push({ kind: 'jump', x: player.pos.x, y: player.pos.y + player.baseRadius });
    }
    const landed = resolvePlayerPlatforms(player, state.platforms);
    if (landed) {
      state.events.push({ kind: 'land', x: player.pos.x, y: player.pos.y + player.baseRadius });
    }
  }

  // 2) 플레이어 간 가벼운 밀어내기 & 무기/아이템/상자/투사체 업데이트
  resolvePlayerSeparation(state.players);
  for (const player of state.players) {
    if (!player.alive) continue;
    const input = inputs[player.id] ?? EMPTY_INPUT;
    updatePlayerWeaponsAndItems(state, player, input, dt);
  }
  updateCrates(state, dt);
  updateDroppedObjects(state, dt);

  // 3) 블라스트존 이탈(KO) 및 애니메이션 상태 갱신
  for (const player of state.players) {
    if (!player.alive) continue;

    if (isOutsideBlastZone(player.pos.x, player.pos.y)) {
      player.stocks = Math.max(0, player.stocks - 1);
      player.alive = false;
      player.respawnTimer = RESPAWN_DELAY;
      player.dryerActive = false;
      state.hitstopTimer = Math.max(state.hitstopTimer, KO_HITSTOP);
      state.events.push({
        kind: 'ko',
        x: player.pos.x,
        y: player.pos.y,
        intensity: player.stocks === 0 ? 2.4 : 1.9,
        color: player.color,
        playerName: player.name,
        eliminated: player.stocks === 0,
      });
    } else {
      updatePlayerAnimState(player, dt);
    }
  }

  // 4) 승패 판정
  const aliveStocks = state.players.filter((p) => p.stocks > 0);
  if (aliveStocks.length <= 1) {
    state.phase = 'ended';
    state.winnerId = aliveStocks.length === 1 ? aliveStocks[0].id : null;
  }
}
