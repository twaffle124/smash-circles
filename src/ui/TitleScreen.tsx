import type { GameMode } from '../game-core/types';
import { sfx } from '../client/audio/sfx';

interface TitleScreenProps {
  onSelectMode: (mode: GameMode) => void;
  onSelectOnline: () => void;
  isTouch: boolean;
}

export function TitleScreen({
  onSelectMode,
  onSelectOnline,
  isTouch,
}: TitleScreenProps) {
  const handleStart = (mode: GameMode) => {
    sfx.unlock();
    onSelectMode(mode);
  };

  const handleOnline = () => {
    sfx.unlock();
    onSelectOnline();
  };

  return (
    <div className="title-screen">
      <div className="title-card">
        <div className="title-mascots" aria-hidden="true">
          <div className="mascot mascot-p1">•_•</div>
          <div className="mascot mascot-p2">•_•</div>
        </div>
        <h1 className="title-heading">SMASH CIRCLES</h1>
        <p className="title-sub">2D 플랫폼 난투</p>

        <div className="title-buttons">
          <button
            type="button"
            className="primary-btn"
            onClick={() => handleStart('local2p')}
          >
            로컬 2P
          </button>
          <button
            type="button"
            className="secondary-btn"
            onClick={() => handleStart('ai')}
          >
            1P vs AI
          </button>
          <button
            type="button"
            className="secondary-btn"
            onClick={handleOnline}
          >
            온라인 대전
          </button>
        </div>

        {!isTouch && (
          <div className="key-guide">
            <div>
              <strong>1P / 온라인</strong> A/D 이동 · W 점프 · S 하강 · F 무기 · G 템
            </div>
            <div>
              <strong>2P (로컬)</strong> ←/→ 이동 · ↑ 점프 · ↓ 하강 · . 무기 · , 템
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
