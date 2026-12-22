import { useRef, useState } from 'react';
import type { TouchButtonId, TouchInputState } from '../client/input/touchInput';
import { sfx } from '../client/audio/sfx';

interface TouchControlsProps {
  touchState: TouchInputState;
}

export function TouchControls({ touchState }: TouchControlsProps) {
  const moveZoneRef = useRef<HTMLDivElement | null>(null);
  const [pressed, setPressed] = useState<Record<TouchButtonId, boolean>>({
    left: false,
    right: false,
    jump: false,
    attack: false,
    useItem: false,
  });

  const syncVisuals = () => {
    setPressed({
      left: touchState.isPressed('left'),
      right: touchState.isPressed('right'),
      jump: touchState.isPressed('jump'),
      attack: touchState.isPressed('attack'),
      useItem: touchState.isPressed('useItem'),
    });
  };

  // 좌측 ◀ / ▶ 슬라이드 방향 전환 지원
  const resolveMoveDir = (clientX: number): TouchButtonId | null => {
    const el = moveZoneRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const relX = clientX - rect.left;
    if (relX < 0 || relX > rect.width) return null;
    return relX < rect.width / 2 ? 'left' : 'right';
  };

  const handleMoveTouch = (e: React.TouchEvent<HTMLDivElement>) => {
    e.preventDefault();
    sfx.unlock();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      touchState.setTouch(t.identifier, resolveMoveDir(t.clientX));
    }
    syncVisuals();
  };

  const handleMoveEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      touchState.clearTouch(e.changedTouches[i].identifier);
    }
    syncVisuals();
  };

  const bindAction = (button: TouchButtonId) => ({
    onTouchStart: (e: React.TouchEvent<HTMLButtonElement>) => {
      e.preventDefault();
      sfx.unlock();
      for (let i = 0; i < e.changedTouches.length; i++) {
        touchState.setTouch(e.changedTouches[i].identifier, button);
      }
      syncVisuals();
    },
    onTouchEnd: (e: React.TouchEvent<HTMLButtonElement>) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        touchState.clearTouch(e.changedTouches[i].identifier);
      }
      syncVisuals();
    },
    onTouchCancel: (e: React.TouchEvent<HTMLButtonElement>) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        touchState.clearTouch(e.changedTouches[i].identifier);
      }
      syncVisuals();
    },
  });

  return (
    <div className="touch-controls" aria-label="터치 조작">
      {/* 좌측 하단: ◀ / ▶ (슬라이드 방향 전환) */}
      <div
        ref={moveZoneRef}
        className="touch-move-group"
        onTouchStart={handleMoveTouch}
        onTouchMove={handleMoveTouch}
        onTouchEnd={handleMoveEnd}
        onTouchCancel={handleMoveEnd}
      >
        <div className={`touch-btn touch-move-btn ${pressed.left ? 'is-active' : ''}`}>◀</div>
        <div className={`touch-btn touch-move-btn ${pressed.right ? 'is-active' : ''}`}>▶</div>
      </div>

      {/* 우측 하단: 큰 네모 점프 + 위쪽 아치형 무기 / 템 */}
      <div className="touch-action-group">
        <button
          type="button"
          className={`touch-btn touch-arc-btn touch-btn-item ${pressed.useItem ? 'is-active' : ''}`}
          {...bindAction('useItem')}
        >
          아이템
        </button>
        <button
          type="button"
          className={`touch-btn touch-arc-btn touch-btn-weapon ${pressed.attack ? 'is-active' : ''}`}
          {...bindAction('attack')}
        >
          공격
        </button>
        <button
          type="button"
          className={`touch-btn touch-jump-btn ${pressed.jump ? 'is-active' : ''}`}
          {...bindAction('jump')}
        >
          점프
        </button>
      </div>
    </div>
  );
}
