import { useRef, useState } from 'react';
import type { TouchButtonId, TouchInputState } from '../client/input/touchInput';
import { sfx } from '../client/audio/sfx';

interface TouchControlsProps {
  touchState: TouchInputState;
  weaponType?: string | null;
  weaponAmmo?: number;
  weaponMaxAmmo?: number;
  itemType?: string | null;
}

/**
 * 무기 잔탄/게이지 원형 테두리 링
 * - 야구방망이(3칸), 새총(5칸): 사용 횟수만큼 균등 분할, 쓸 때마다 1칸씩 소모
 * - 드라이기(3초): 연속 원형 게이지로 감소
 */
export function WeaponAmmoRing({
  weaponType,
  ammo,
  maxAmmo,
}: {
  weaponType: string;
  ammo: number;
  maxAmmo: number;
}) {
  if (maxAmmo <= 0) return null;
  const r = 27;
  const cx = 30;
  const cy = 30;
  const circ = 2 * Math.PI * r;

  if (weaponType === 'dryer') {
    const ratio = Math.max(0, Math.min(1, ammo / maxAmmo));
    const dashLen = circ * ratio;
    return (
      <svg viewBox="0 0 60 60" className="ammo-ring" aria-hidden="true">
        <circle cx={cx} cy={cy} r={r} fill="none" stroke="rgba(31,30,27,0.16)" strokeWidth="3.5" />
        <circle
          cx={cx}
          cy={cy}
          r={r}
          fill="none"
          stroke="#E05347"
          strokeWidth="4.2"
          strokeDasharray={`${dashLen} ${circ}`}
          strokeLinecap="round"
          transform={`rotate(-90 ${cx} ${cy})`}
        />
      </svg>
    );
  }

  const count = Math.max(1, Math.round(maxAmmo));
  const gap = count > 1 ? 6 : 0;
  const segLen = Math.max(2, (circ - gap * count) / count);

  return (
    <svg viewBox="0 0 60 60" className="ammo-ring" aria-hidden="true">
      {Array.from({ length: count }).map((_, i) => {
        const filled = i < Math.ceil(ammo);
        const startDeg = -90 + (i * 360) / count + (gap / circ) * 180;
        return (
          <circle
            key={i}
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={filled ? '#E05347' : 'rgba(31,30,27,0.18)'}
            strokeWidth="4.2"
            strokeDasharray={`${segLen} ${circ}`}
            strokeLinecap="round"
            transform={`rotate(${startDeg} ${cx} ${cy})`}
          />
        );
      })}
    </svg>
  );
}

function ShoeIcon() {
  return (
    <svg viewBox="0 0 28 28" className="touch-shoe-icon" aria-hidden="true">
      <path
        d="M5 17V9h6v4l6 3.5c2.2.8 4.5 1.2 6 1.5a2 2 0 0 1 1.5 2v1H5v-4z"
        fill="currentColor"
      />
      <path d="M5 20.5h19.5" stroke="#F7F6F2" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function WeaponIcon({ type }: { type: string }) {
  if (type === 'bat') {
    return (
      <svg viewBox="0 0 24 24" className="touch-icon" aria-hidden="true">
        <path d="M5 19L16.5 4.5a2.4 2.4 0 0 1 3.4 3.4L7 20z" fill="#C8925A" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M4.8 18.2l2 2" stroke="#1F1E1B" strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    );
  }
  if (type === 'balloon_sword') {
    return (
      <svg viewBox="0 0 24 24" className="touch-icon" aria-hidden="true">
        <rect x="3" y="10" width="5" height="4" rx="2" fill="#F29A8C" stroke="currentColor" strokeWidth="1.4" />
        <circle cx="9.5" cy="9" r="2.2" fill="#F4DA6B" stroke="currentColor" strokeWidth="1.3" />
        <circle cx="9.5" cy="15" r="2.2" fill="#F4DA6B" stroke="currentColor" strokeWidth="1.3" />
        <rect x="11" y="9" width="10.5" height="6" rx="3" fill="#FF6B8A" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    );
  }
  if (type === 'slingshot') {
    return (
      <svg viewBox="0 0 24 24" className="touch-icon" aria-hidden="true">
        <path d="M12 20v-7m0 0L7 6m5 7l5-7" fill="none" stroke="#7A5438" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M7.5 7Q12 11 16.5 7" fill="none" stroke="#E05347" strokeWidth="1.6" />
      </svg>
    );
  }
  if (type === 'watergun') {
    return (
      <svg viewBox="0 0 24 24" className="touch-icon" aria-hidden="true">
        <rect x="3.5" y="8" width="13.5" height="6" rx="2" fill="#5BA3D0" stroke="currentColor" strokeWidth="1.5" />
        <rect x="6.5" y="14" width="4" height="5.5" rx="1" fill="#8EC5E8" stroke="currentColor" strokeWidth="1.4" />
        <circle cx="20" cy="11" r="2" fill="#5BA3D0" />
      </svg>
    );
  }
  if (type === 'broom') {
    return (
      <svg viewBox="0 0 24 24" className="touch-icon" aria-hidden="true">
        <path d="M4.5 19.5l9.5-9.5" stroke="#8C6239" strokeWidth="2.5" strokeLinecap="round" />
        <path d="M11 8l5-4 4 4-4 5z" fill="#E6C27A" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        <path d="M14 11l3-3M12.5 9.5l3-3" stroke="#8C6239" strokeWidth="1.1" />
      </svg>
    );
  }
  if (type === 'dryer') {
    return (
      <svg viewBox="0 0 24 24" className="touch-icon" aria-hidden="true">
        <rect x="3.5" y="7" width="12.5" height="7" rx="2.5" fill="#55544E" stroke="currentColor" strokeWidth="1.4" />
        <rect x="6.5" y="13.5" width="4" height="6" rx="1" fill="#55544E" stroke="currentColor" strokeWidth="1.4" />
        <path d="M18 8h3M18 11h2M18 14h3" stroke="#5BA3D0" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  return null;
}

export function ItemIcon({ type }: { type: string }) {
  if (type === 'banana') {
    return (
      <svg viewBox="0 0 24 24" className="touch-icon" aria-hidden="true">
        <path d="M12 5c4 3 7 8 7 13-3-2-5-2-7-1-2-1-4-1-7 1 0-5 3-10 7-13z" fill="#F2D04E" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
      </svg>
    );
  }
  if (type === 'bomb') {
    return (
      <svg viewBox="0 0 24 24" className="touch-icon" aria-hidden="true">
        <circle cx="11" cy="14" r="6" fill="#2C2B27" />
        <path d="M14 9l3-3" stroke="#7A5438" strokeWidth="2" strokeLinecap="round" />
        <circle cx="18.5" cy="4.5" r="2.2" fill="#E05347" />
      </svg>
    );
  }
  if (type === 'umbrella') {
    return (
      <svg viewBox="0 0 24 24" className="touch-icon" aria-hidden="true">
        <path d="M3.5 12.5a8.5 8.5 0 0 1 17 0z" fill="#8EC5E8" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M12 4v14a2 2 0 0 1-4 0" fill="none" stroke="#6E4F35" strokeWidth="1.9" strokeLinecap="round" />
      </svg>
    );
  }
  if (type === 'glue') {
    return (
      <svg viewBox="0 0 24 24" className="touch-icon" aria-hidden="true">
        {/* 흔히 아는 초록색 몸통 + 노란 뚜껑 + 노란 하단 딱풀 */}
        <rect x="8.5" y="3" width="7" height="3.5" rx="1" fill="#F4DA6B" stroke="currentColor" strokeWidth="1.3" />
        <rect x="8" y="6.5" width="8" height="10.5" rx="1" fill="#4CAF50" stroke="currentColor" strokeWidth="1.4" />
        <rect x="7.5" y="17" width="9" height="4" rx="1.2" fill="#E5C23E" stroke="currentColor" strokeWidth="1.4" />
      </svg>
    );
  }
  if (type === 'bubble') {
    return (
      <svg viewBox="0 0 24 24" className="touch-icon" aria-hidden="true">
        <circle cx="12" cy="12" r="7.2" fill="rgba(142,197,232,0.45)" stroke="#5BA3D0" strokeWidth="2" />
        <circle cx="9.2" cy="9.2" r="2.1" fill="#FFFFFF" />
      </svg>
    );
  }
  if (type === 'mushroom') {
    return (
      <svg viewBox="0 0 24 24" className="touch-icon" aria-hidden="true">
        <path d="M4.5 13a7.5 7.5 0 0 1 15 0z" fill="#E05347" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        <rect x="9" y="13" width="6" height="6" rx="1.5" fill="#F7F6F2" stroke="currentColor" strokeWidth="1.6" />
      </svg>
    );
  }
  return null;
}

export function TouchControls({
  touchState,
  weaponType,
  weaponAmmo = 0,
  weaponMaxAmmo = 0,
  itemType,
}: TouchControlsProps) {
  const dpadRef = useRef<HTMLDivElement | null>(null);
  const [pressed, setPressed] = useState<Record<TouchButtonId, boolean>>({
    left: false,
    right: false,
    up: false,
    down: false,
    jump: false,
    attack: false,
    useItem: false,
  });

  const syncVisuals = () => {
    setPressed({
      left: touchState.isPressed('left'),
      right: touchState.isPressed('right'),
      up: touchState.isPressed('up'),
      down: touchState.isPressed('down'),
      jump: touchState.isPressed('jump'),
      attack: touchState.isPressed('attack'),
      useItem: touchState.isPressed('useItem'),
    });
  };

  // 8방향(대각선 허용) 판정: 달리면서 ▲+공격, ▼+공격이 자연스럽게 연결됨
  const resolveDpadDirs = (clientX: number, clientY: number): TouchButtonId[] => {
    const el = dpadRef.current;
    if (!el) return [];
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist < 10) return [];

    const dirs: TouchButtonId[] = [];
    const threshold = dist * 0.42;
    if (dx < -threshold) dirs.push('left');
    else if (dx > threshold) dirs.push('right');
    if (dy < -threshold) dirs.push('up');
    else if (dy > threshold) dirs.push('down');
    return dirs;
  };

  const handleDpadTouch = (e: React.TouchEvent<HTMLDivElement>) => {
    e.preventDefault();
    sfx.unlock();
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      touchState.setTouchMulti(t.identifier, resolveDpadDirs(t.clientX, t.clientY));
    }
    syncVisuals();
  };

  const handleDpadEnd = (e: React.TouchEvent<HTMLDivElement>) => {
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
      {/* 좌측 하단: 4방향 십자패드 (누른 채 슬라이드 방향 전환 지원) */}
      <div
        ref={dpadRef}
        className="touch-dpad"
        aria-label="방향 패드"
        onTouchStart={handleDpadTouch}
        onTouchMove={handleDpadTouch}
        onTouchEnd={handleDpadEnd}
        onTouchCancel={handleDpadEnd}
      >
        <div className={`touch-btn dpad-btn dpad-up ${pressed.up ? 'is-active' : ''}`}>▲</div>
        <div className={`touch-btn dpad-btn dpad-left ${pressed.left ? 'is-active' : ''}`}>◀</div>
        <div className={`touch-btn dpad-btn dpad-right ${pressed.right ? 'is-active' : ''}`}>▶</div>
        <div className={`touch-btn dpad-btn dpad-down ${pressed.down ? 'is-active' : ''}`}>▼</div>
      </div>

      {/* 우측 하단: 신발 아이콘 점프 + 아치형 공격 / 아이템 */}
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
          {weaponType && weaponMaxAmmo > 0 && (
            <WeaponAmmoRing
              weaponType={weaponType}
              ammo={weaponAmmo}
              maxAmmo={weaponMaxAmmo}
            />
          )}
          {weaponType ? <WeaponIcon type={weaponType} /> : '공격'}
        </button>
        <button
          type="button"
          className={`touch-btn touch-jump-btn ${pressed.jump ? 'is-active' : ''}`}
          aria-label="점프"
          {...bindAction('jump')}
        >
          <ShoeIcon />
        </button>
      </div>
    </div>
  );
}
