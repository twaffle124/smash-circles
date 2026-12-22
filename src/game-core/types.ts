export type GameMode = 'local2p' | 'ai';
export type WeaponType =
  | 'bat'
  | 'slingshot'
  | 'dryer'
  | 'watergun'
  | 'broom'
  | 'balloon_sword';
export type ItemType =
  | 'banana'
  | 'bomb'
  | 'mushroom'
  | 'umbrella'
  | 'glue'
  | 'bubble';
export type PlatformKind = 'solid' | 'oneway';
export type GamePhase = 'playing' | 'paused' | 'ended';
export type PlayerAnimState =
  | 'idle'
  | 'run'
  | 'jump'
  | 'fall'
  | 'attack'
  | 'hit'
  | 'slip';

export interface Vec2 {
  x: number;
  y: number;
}

export interface Platform {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: PlatformKind;
}

export interface BlastZone {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface InputFrame {
  tick: number;
  moveX: -1 | 0 | 1;
  aimY?: -1 | 0 | 1; // -1: 위, 0: 기본, 1: 아래 (방향 공격용)
  jump: boolean;
  jumpPressed: boolean;
  dropDown: boolean;
  attack: boolean;
  useItem: boolean;
}

export interface WeaponState {
  type: WeaponType;
  ammo: number; // bat: uses, slingshot: shots, dryer: seconds remaining
  maxAmmo: number;
}

export interface PlayerState {
  id: string;
  name: string;
  color: string;
  accentColor: string;
  pos: Vec2;
  prevPos: Vec2;
  vel: Vec2;
  facing: -1 | 1;
  baseRadius: number;
  scale: number;

  grounded: boolean;
  jumpsLeft: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  dropThroughTimer: number;

  percent: number;
  stocks: number;
  invulnTimer: number;
  hitstunTimer: number;
  attackCooldown: number;
  attackActiveTimer: number;
  attackKind:
    | 'none'
    | 'punch'
    | 'bat'
    | 'slingshot'
    | 'dryer'
    | 'watergun'
    | 'broom'
    | 'balloon_sword';
  attackAimY?: -1 | 0 | 1;
  attackHitIds: string[];
  attackTriggered: boolean;
  itemCooldown: number;
  itemPressedPrev: boolean;
  dryerTickTimer: number;
  dryerActive: boolean;

  weapon: WeaponState | null;
  item: ItemType | null;
  giantTimer: number;
  slipTimer: number;
  slowTimer: number;
  umbrellaTimer: number;
  rootedTimer: number;
  bubbledTimer: number;
  glueImmuneTimer: number;
  balloonCharge: number;
  respawnTimer: number;

  alive: boolean;
  hitFlashTimer: number;
  squashX: number;
  squashY: number;
  animState: PlayerAnimState;
  animTime: number;
}

export interface CrateState {
  id: string;
  pos: Vec2;
  prevPos: Vec2;
  vel: Vec2;
  w: number;
  h: number;
  grounded: boolean;
  rewardKind: 'weapon' | 'item';
  rewardType: WeaponType | ItemType;
  ttl: number;
}

export type DroppedObjectKind =
  | 'slingshot_stone'
  | 'banana_trap'
  | 'time_bomb'
  | 'water'
  | 'bubble'
  | 'glue';

export interface DroppedObject {
  id: string;
  ownerId: string | null;
  kind: DroppedObjectKind;
  pos: Vec2;
  prevPos: Vec2;
  vel: Vec2;
  radius: number;
  timer: number;
  selfGraceTimer: number; // owner cannot be hit/slipped during grace period
  grounded: boolean;
  rotation: number;
}

export type GameEventKind =
  | 'jump'
  | 'punch'
  | 'bat_hit'
  | 'slingshot_fire'
  | 'slingshot_hit'
  | 'dryer_blow'
  | 'banana_place'
  | 'banana_slip'
  | 'bomb_throw'
  | 'bomb_explode'
  | 'mushroom_use'
  | 'crate_spawn'
  | 'crate_break'
  | 'ko'
  | 'land';

export interface GameEvent {
  kind: GameEventKind;
  x: number;
  y: number;
  intensity?: number;
  color?: string;
  playerName?: string;
  eliminated?: boolean;
}

export interface GameState {
  tick: number;
  elapsedTime: number;
  rngState: number;
  nextEntityId: number;
  mode: GameMode;
  phase: GamePhase;
  hitstopTimer: number;
  winnerId: string | null;

  players: PlayerState[];
  crates: CrateState[];
  objects: DroppedObject[];
  platforms: Platform[];
  crateSpawnTimer: number;
  events: GameEvent[];
}

export interface KeyBindings {
  left: string;
  right: string;
  jump: string;
  down: string;
  attack: string;
  useItem: string;
}
