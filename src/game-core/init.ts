import type { GameMode, GameState, PlayerState } from './types';
import {
  CRATE_FIRST_SPAWN,
  INITIAL_STOCKS,
  PLAYER_BASE_RADIUS,
  PLAYER_COLORS,
  PLAYER_SLOTS,
} from './constants';
import { createStagePlatforms } from './map';

function createPlayer(
  id: string,
  name: string,
  color: string,
  accentColor: string,
  x: number,
  y: number,
  facing: -1 | 1,
): PlayerState {
  return {
    id,
    name,
    color,
    accentColor,
    pos: { x, y },
    prevPos: { x, y },
    vel: { x: 0, y: 0 },
    facing,
    baseRadius: PLAYER_BASE_RADIUS,
    scale: 1,

    grounded: false,
    jumpsLeft: 2,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    dropThroughTimer: 0,

    percent: 0,
    stocks: INITIAL_STOCKS,
    invulnTimer: 0,
    hitstunTimer: 0,
    attackCooldown: 0,
    attackActiveTimer: 0,
    attackKind: 'none',
    attackHitIds: [],
    attackTriggered: false,
    itemCooldown: 0,
    itemPressedPrev: false,
    dryerTickTimer: 0,
    dryerActive: false,

    weapon: null,
    item: null,
    giantTimer: 0,
    slipTimer: 0,
    slowTimer: 0,
    umbrellaTimer: 0,
    rootedTimer: 0,
    bubbledTimer: 0,
    glueImmuneTimer: 0,
    balloonCharge: 0,
    respawnTimer: 0,

    alive: true,
    hitFlashTimer: 0,
    squashX: 1,
    squashY: 1,
    animState: 'idle',
    animTime: 0,
  };
}

export function createInitialState(
  mode: GameMode,
  seed: number,
  activeSlots: ReadonlyArray<(typeof PLAYER_SLOTS)[number]> = ['p1', 'p2'],
  nameMap?: Partial<Record<string, string>>,
): GameState {
  const safeSeed = seed >>> 0 || 123456789;
  const players: PlayerState[] = activeSlots.map((slot) => {
    const cfg = PLAYER_COLORS[slot];
    const displayName =
      nameMap?.[slot] || (mode === 'ai' && slot !== 'p1' ? 'AI' : cfg.name);
    return createPlayer(
      slot,
      displayName,
      cfg.color,
      cfg.accent,
      cfg.spawnX,
      480,
      cfg.facing,
    );
  });

  return {
    tick: 0,
    elapsedTime: 0,
    rngState: safeSeed,
    nextEntityId: 0,
    mode,
    phase: 'playing',
    hitstopTimer: 0,
    winnerId: null,

    players,
    crates: [],
    objects: [],
    platforms: createStagePlatforms(),
    crateSpawnTimer: CRATE_FIRST_SPAWN,
    events: [],
  };
}
