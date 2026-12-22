import type { InputFrame } from '../../game-core/types';

export type TouchButtonId = 'left' | 'right' | 'up' | 'down' | 'jump' | 'attack' | 'useItem';

/**
 * 멀티터치 identifier 기반 Map 추적기.
 * 4방향 패드(상/하/좌/우)와 점프/공격/아이템 동시 입력을 안전하게 처리합니다.
 */
export class TouchInputState {
  private activeTouches = new Map<number, TouchButtonId[]>();
  private jumpEdgeQueued = false;

  setTouch(identifier: number, button: TouchButtonId | null): void {
    this.setTouchMulti(identifier, button ? [button] : []);
  }

  setTouchMulti(identifier: number, buttons: TouchButtonId[]): void {
    const prev = this.activeTouches.get(identifier) ?? [];
    if (buttons.length === 0) {
      this.activeTouches.delete(identifier);
      return;
    }
    if (buttons.includes('jump') && !prev.includes('jump')) {
      this.jumpEdgeQueued = true;
    }
    this.activeTouches.set(identifier, buttons);
  }

  clearTouch(identifier: number): void {
    this.activeTouches.delete(identifier);
  }

  clearAll(): void {
    this.activeTouches.clear();
    this.jumpEdgeQueued = false;
  }

  isPressed(button: TouchButtonId): boolean {
    for (const active of this.activeTouches.values()) {
      if (active.includes(button)) return true;
    }
    return false;
  }

  sample(tick: number): InputFrame {
    const left = this.isPressed('left');
    const right = this.isPressed('right');
    const up = this.isPressed('up');
    const down = this.isPressed('down');
    const moveX: -1 | 0 | 1 = left === right ? 0 : right ? 1 : -1;
    const aimY: -1 | 0 | 1 = up === down ? 0 : up ? -1 : 1;
    const jump = this.isPressed('jump');
    const jumpPressed = this.jumpEdgeQueued;
    this.jumpEdgeQueued = false;

    return {
      tick,
      moveX,
      aimY,
      jump,
      jumpPressed,
      dropDown: down,
      attack: this.isPressed('attack'),
      useItem: this.isPressed('useItem'),
    };
  }
}

export function mergeInputs(a: InputFrame, b: InputFrame): InputFrame {
  const moveX: -1 | 0 | 1 = b.moveX !== 0 ? b.moveX : a.moveX;
  const aimY: -1 | 0 | 1 = (b.aimY ?? 0) !== 0 ? (b.aimY ?? 0) : (a.aimY ?? 0);
  return {
    tick: a.tick,
    moveX,
    aimY,
    jump: a.jump || b.jump,
    jumpPressed: a.jumpPressed || b.jumpPressed,
    dropDown: a.dropDown || b.dropDown,
    attack: a.attack || b.attack,
    useItem: a.useItem || b.useItem,
  };
}
