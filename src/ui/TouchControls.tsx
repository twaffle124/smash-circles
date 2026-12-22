import { useRef, useState } from 'react';
import type { TouchButtonId, TouchInputState } from '../client/input/touchInput';
import { sfx } from '../client/audio/sfx';

interface TouchControlsProps {
  touchState: TouchInputState;
  weaponType?: string | null;
  itemType?: string | null;
}

function WeaponIcon({ type }: { type: string }) {
  if (type === 'bat') {
    return (
      <svg viewBox="0 0 24 24" className="touch-icon" aria-hidden="true">
        <path d="M5 19l11-11a2.2 2.2 0 1 1 3 3L8 22z" fill="#D9B382" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      </svg>
    );
  }
  if (type === 'slingshot') {
    return (
      <svg viewBox="0 0 24 24" className="touch-icon" aria-hidden="true">
        <path d="M12 20v-7m0 0L7 6m5 7l5-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (type === 'dryer') {
    return (
      <svg viewBox="0 0 24 24" className="touch-icon" aria-hidden="true">
        <rect x="4" y="7" width="12" height="7" rx="2.5" fill="currentColor" />
        <rect x="7" y="13" width="4" height="6" rx="1" fill="currentColor" />
        <path d="M18 8h3M18 11h2M18 14h3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  return null;
}

function ItemIcon({ type }: { type: string }) {
  if (type === 'banana') {
    return (
      <svg viewBox="0 0 24 24" className="touch-icon" aria-hidden="true">
        <path d="M12 5c4 3 7 8 7 13-3-2-5-2-7-1-2-1-4-1-7 1 0-5 3-10 7-13z" fill="#F2D04E" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      </svg>
    );
  }
  if (type === 'bomb') {
    return (
      <svg viewBox="0 0 24 24" className="touch-icon" aria-hidden="true">
        <circle cx="11" cy="14" r="6" fill="currentColor" />
        <path d="M14 9l3-3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <circle cx="18.5" cy="4.5" r="2" fill="#E05347" />
      </svg>
    );
  }
  if (type === 'mushroom') {
    return (
      <svg viewBox="0 0 24 24" className="touch-icon" aria-hidden="true">
        <path d="M5 13a7 7 0 0 1 14 0z" fill="#E05347" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        <rect x="9" y="13" width="6" height="6" rx="1.5" fill="#F7F6F2" stroke="currentColor" strokeWidth="1.8" />
      </svg>
    );
  }
  return null;
}

export function TouchControls({ touchState, weaponType, itemType }: TouchControlsProps) {
  const moveZoneRef = useRef<HTMLDivElement | null>(null);
  const moveStartYRef = useRef<Map<number, number>>(new Map());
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
    let anyDrop = false;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (!moveStartYRef.current.has(t.identifier)) {
        moveStartYRef.current.set(t.identifier, t.clientY);
      }
      const startY = moveStartYRef.current.get(t.identifier) ?? t.clientY;
      if (t.clientY - startY >= 20) {
        anyDrop = true;
      }
      touchState.setTouch(t.identifier, resolveMoveDir(t.clientX));
    }
    if (anyDrop) {
      touchState.setDropDown(true);
    }
    syncVisuals();
  };

  const handleMoveEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    e.preventDefault();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const id = e.changedTouches[i].identifier;
      touchState.clearTouch(id);
      moveStartYRef.current.delete(id);
    }
    if (moveStartYRef.current.size === 0) {
      touchState.setDropDown(false);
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

      {/* 우측 하단: 큰 네모 점프 + 위쪽 아치형 공격 / 아이템 */}
      <div className="touch-action-group">
        <button
          type="button"
          className={`touch-btn touch-arc-btn touch-btn-item ${pressed.useItem ? 'is-active' : ''}`}
          aria-label="아이템"
          {...bindAction('useItem')}
        >
          {itemType ? <ItemIcon type={itemType} /> : '아이템'}
        </button>
        <button
          type="button"
          className={`touch-btn touch-arc-btn touch-btn-weapon ${pressed.attack ? 'is-active' : ''}`}
          aria-label="공격"
          {...bindAction('attack')}
        >
          {weaponType ? <WeaponIcon type={weaponType} /> : '공격'}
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
