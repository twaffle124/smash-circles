import type { BlastZone, KeyBindings } from './types';

export const WORLD_WIDTH = 1280;
export const WORLD_HEIGHT = 720;

export const FIXED_DT = 1 / 60;
export const MAX_FRAME_DT = 0.05;

export const BACKGROUND_COLOR = '#F7F6F2';
export const INK_COLOR = '#1F1E1B';

export const PLAYER_1_COLOR = '#F29A8C'; // 1P 코랄
export const PLAYER_1_ACCENT = '#D96B5B';
export const PLAYER_2_COLOR = '#8EC5E8'; // 2P 하늘
export const PLAYER_2_ACCENT = '#5BA3D0';
export const PLAYER_3_COLOR = '#F4DA6B'; // 3P 노랑
export const PLAYER_3_ACCENT = '#C9A62A';
export const PLAYER_4_COLOR = '#98D8A6'; // 4P 연두
export const PLAYER_4_ACCENT = '#58A86C';

export const PLAYER_SLOTS = ['p1', 'p2', 'p3', 'p4'] as const;

export const PLAYER_COLORS: Record<
  (typeof PLAYER_SLOTS)[number],
  { name: string; color: string; accent: string; spawnX: number; facing: -1 | 1 }
> = {
  p1: { name: '1P', color: PLAYER_1_COLOR, accent: PLAYER_1_ACCENT, spawnX: 330, facing: 1 },
  p2: { name: '2P', color: PLAYER_2_COLOR, accent: PLAYER_2_ACCENT, spawnX: 950, facing: -1 },
  p3: { name: '3P', color: PLAYER_3_COLOR, accent: PLAYER_3_ACCENT, spawnX: 520, facing: 1 },
  p4: { name: '4P', color: PLAYER_4_COLOR, accent: PLAYER_4_ACCENT, spawnX: 760, facing: -1 },
};

// 블라스트존: 1280x720 바깥 여유 경계
export const BLAST_ZONE: BlastZone = {
  left: -170,
  right: WORLD_WIDTH + 170,
  top: -200,
  bottom: WORLD_HEIGHT + 160,
};

// 키 매핑 (단일 진실 공급원)
export const KEY_BINDINGS: { p1: KeyBindings; p2: KeyBindings } = {
  p1: {
    left: 'KeyA',
    right: 'KeyD',
    jump: 'KeyW',
    down: 'KeyS',
    attack: 'KeyF',
    useItem: 'KeyG',
  },
  p2: {
    left: 'ArrowLeft',
    right: 'ArrowRight',
    jump: 'ArrowUp',
    down: 'ArrowDown',
    attack: 'Period',
    useItem: 'Comma',
  },
};

// 물리 상수
export const GRAVITY = 1900;
export const MAX_FALL_SPEED = 980;
export const GROUND_ACCEL = 3200;
export const AIR_ACCEL = 2200;
export const GROUND_FRICTION = 2600;
export const AIR_DRAG = 520;
export const HITSTUN_DRAG = 260;
export const MOVE_MAX_SPEED = 390;
export const JUMP_VELOCITY = -685;
export const DOUBLE_JUMP_VELOCITY = -635;
export const DROP_THROUGH_DURATION = 0.24;
export const COYOTE_TIME = 0.1;
export const JUMP_BUFFER_TIME = 0.12;
export const KO_HITSTOP = 0.083; // ~5프레임 (60Hz 기준)

// 플레이어 기본 수치
export const PLAYER_BASE_RADIUS = 24;
export const INITIAL_STOCKS = 3;
export const RESPAWN_DELAY = 0.9;
export const RESPAWN_INVULN = 1.8;
export const RESPAWN_POS = { x: WORLD_WIDTH / 2, y: 120 };

// 거대화 버섯
export const GIANT_DURATION = 5.0;
export const GIANT_SCALE = 1.55;
export const GIANT_DEALT_KB_MULT = 1.5;
export const GIANT_TAKEN_KB_MULT = 0.6;

// 상자 드롭
export const CRATE_FIRST_SPAWN = 4.0;
export const CRATE_MIN_INTERVAL = 7.0;
export const CRATE_MAX_INTERVAL = 10.0;
export const CRATE_MAX_COUNT = 2;
export const CRATE_WIDTH = 44;
export const CRATE_HEIGHT = 44;
export const CRATE_TTL = 18.0;
export const CRATE_FALL_SPEED = 180;

// 무기/아이템 수치
export const ATTACK_STATS = {
  punch: {
    damage: 8,
    baseKb: 260,
    kbScale: 4.5,
    angleRad: -0.48,
    range: 48,
    height: 44,
    cooldown: 0.28,
    activeTime: 0.12,
    hitstop: 0.04,
  },
  bat: {
    damage: 22,
    baseKb: 520,
    kbScale: 9.2,
    angleRad: -0.62,
    range: 92,
    height: 64,
    cooldown: 0.44,
    activeTime: 0.16,
    hitstop: 0.067, // ~4프레임
    ammo: 3,
  },
  slingshot: {
    damage: 6,
    baseKb: 220,
    kbScale: 3.4,
    angleRad: -0.32,
    cooldown: 0.34,
    ammo: 5,
    stoneSpeed: 880,
    stoneRadius: 9,
    stoneTtl: 1.6,
  },
  dryer: {
    damage: 1,
    baseKb: 190,
    kbScale: 2.3,
    angleRad: -0.14,
    range: 215,
    height: 74,
    ammoSeconds: 3.0,
    tickInterval: 0.1,
    pushForce: 920,
  },
  banana: {
    damage: 5,
    baseKb: 210,
    kbScale: 2.6,
    radius: 16,
    ttl: 15.0,
    selfGrace: 0.38,
    slipDuration: 0.55,
    throwVx: 330,
    throwVy: -310,
  },
  watergun: {
    damage: 3,
    baseKb: 140,
    kbScale: 1.8,
    cooldown: 0.16,
    ammo: 8,
    speed: 720,
    radius: 7,
    ttl: 1.1,
    slowDuration: 0.8,
  },
  broom: {
    damage: 8,
    baseKb: 460,
    kbScale: 8.6,
    angleRad: -0.16,
    range: 108,
    height: 62,
    cooldown: 0.42,
    activeTime: 0.16,
    hitstop: 0.055,
    ammo: 3,
  },
  balloon_sword: {
    damage: [10, 12, 24] as const,
    baseKb: [260, 340, 560] as const,
    kbScale: [4.2, 5.4, 8.8] as const,
    range: [72, 96, 124] as const,
    height: [54, 72, 92] as const,
    cooldown: 0.34,
    activeTime: 0.15,
    hitstop: [0.04, 0.055, 0.09] as const,
    recoilVx: 240,
  },
  umbrella: {
    duration: 1.5,
  },
  glue: {
    ttl: 8.0,
    radius: 36,
    rootDuration: 0.6,
    retriggerCooldown: 1.1,
    selfGrace: 0.35,
  },
  bubble: {
    speed: 230,
    radius: 16,
    ttl: 3.2,
    trapDuration: 1.0,
    popDamage: 6,
    popBaseKb: 310,
    popKbScale: 3.8,
    selfGrace: 0.35,
  },
  bomb: {
    damage: 30,
    baseKb: 590,
    kbScale: 8.8,
    radius: 15,
    fuse: 2.0,
    blastRadius: 150,
    selfGrace: 0.38,
    throwVx: 390,
    throwVy: -470,
    hitstop: 0.083, // ~5프레임
  },
} as const;
