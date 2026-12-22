import { useEffect, useState } from 'react';
import type { GameMode } from '../game-core/types';
import { sfx } from '../client/audio/sfx';

interface TitleScreenProps {
  nickname: string;
  onNicknameChange: (name: string) => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onSelectLocal: (mode: GameMode) => void;
  errorMessage?: string | null;
}

function canFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(document.documentElement.requestFullscreen);
}

export function TitleScreen({
  nickname,
  onNicknameChange,
  onCreateRoom,
  onJoinRoom,
  onSelectLocal,
  errorMessage,
}: TitleScreenProps) {
  const [joinCode, setJoinCode] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const fullscreenSupported = canFullscreen();

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await document.documentElement.requestFullscreen();
      }
    } catch {
      // 미지원 브라우저/거부 시 에러 없이 무시
    }
  };

  const handleCreate = () => {
    sfx.unlock();
    onCreateRoom();
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.replace(/\D/g, '').slice(0, 4);
    if (cleaned.length !== 4) return;
    sfx.unlock();
    onJoinRoom(cleaned);
  };

  const handleLocal = (mode: GameMode) => {
    sfx.unlock();
    onSelectLocal(mode);
  };

  return (
    <div className="soft-screen">
      <div className="soft-card soft-card-title">
        {fullscreenSupported && (
          <button
            type="button"
            className="card-corner-btn"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? '전체화면 종료' : '전체화면'}
            title={isFullscreen ? '전체화면 종료' : '전체화면'}
          >
            {isFullscreen ? '축소' : '전체화면'}
          </button>
        )}

        <div className="soft-col-brand">
          <div className="title-mascots" aria-hidden="true">
            <div className="mascot mascot-p1">•_•</div>
            <div className="mascot mascot-p2">•_•</div>
          </div>
          <h1 className="soft-title">SMASH CIRCLES</h1>
          <p className="soft-subtitle">동그라미들끼리의 싸움</p>

          {errorMessage && (
            <div className="soft-error" role="alert">
              {errorMessage}
            </div>
          )}

          <div className="soft-field">
            <label className="soft-label" htmlFor="nickname-input">
              닉네임
            </label>
            <input
              id="nickname-input"
              type="text"
              className="soft-input"
              value={nickname}
              onChange={(e) => onNicknameChange(e.target.value.slice(0, 12))}
              placeholder="닉네임 입력"
              maxLength={12}
              autoComplete="off"
              aria-label="닉네임"
            />
          </div>
        </div>

        <div className="soft-col-actions">
          <button type="button" className="soft-btn soft-btn-dark" onClick={handleCreate}>
            방 만들기
          </button>

          <div className="soft-divider">
            <span>또는 코드로 참가</span>
          </div>

          <form className="soft-join-row" onSubmit={handleJoinSubmit}>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              className="soft-input soft-code-input"
              value={joinCode}
              onChange={(e) =>
                setJoinCode(e.target.value.replace(/\D/g, '').slice(0, 4))
              }
              placeholder="코드를 입력하세요."
              maxLength={4}
              autoComplete="off"
              spellCheck={false}
              aria-label="방 코드 4자리 숫자"
            />
            <button
              type="submit"
              className="soft-btn soft-btn-blue"
              disabled={joinCode.length !== 4}
            >
              참가
            </button>
          </form>

          <div className="soft-sub-links soft-pc-only">
            <button
              type="button"
              className="soft-link"
              onClick={() => handleLocal('local2p')}
            >
              로컬 2P
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
