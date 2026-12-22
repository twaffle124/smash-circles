import type { InputFrame, KeyBindings } from '../../game-core/types';
import { KEY_BINDINGS } from '../../game-core/constants';

export class KeyboardInput {
  private held = new Set<string>();
  private jumpEdgeQueued = { p1: false, p2: false };
  private allCodes: Set<string>;

  constructor() {
    this.allCodes = new Set([
      ...Object.values(KEY_BINDINGS.p1),
      ...Object.values(KEY_BINDINGS.p2),
    ]);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (this.allCodes.has(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) {
      if (e.code === KEY_BINDINGS.p1.jump) this.jumpEdgeQueued.p1 = true;
      if (e.code === KEY_BINDINGS.p2.jump) this.jumpEdgeQueued.p2 = true;
    }
    this.held.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.held.delete(e.code);
  };

  private onBlur = (): void => {
    this.held.clear();
    this.jumpEdgeQueued.p1 = false;
    this.jumpEdgeQueued.p2 = false;
  };

  attach(): void {
    window.addEventListener('keydown', this.onKeyDown, { passive: false });
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  detach(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
  }

  sample(playerKey: 'p1' | 'p2', tick: number): InputFrame {
    const b: KeyBindings = KEY_BINDINGS[playerKey];
    const left = this.held.has(b.left);
    const right = this.held.has(b.right);
    const moveX: -1 | 0 | 1 = left === right ? 0 : right ? 1 : -1;
    const up = this.held.has(b.jump);
    const down = this.held.has(b.down);
    const aimY: -1 | 0 | 1 = up === down ? 0 : up ? -1 : 1;
    const jump = up;
    const jumpPressed = this.jumpEdgeQueued[playerKey];
    this.jumpEdgeQueued[playerKey] = false;

    return {
      tick,
      moveX,
      aimY,
      jump,
      jumpPressed,
      dropDown: down,
      attack: this.held.has(b.attack),
      useItem: this.held.has(b.useItem),
    };
  }
}
