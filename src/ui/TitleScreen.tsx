import { useState } from 'react';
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

export function TitleScreen({
  nickname,
  onNicknameChange,
  onCreateRoom,
  onJoinRoom,
  onSelectLocal,
  errorMessage,
}: TitleScreenProps) {
  const [joinCode, setJoinCode] = useState('');

  const handleCreate = () => {
    sfx.unlock();
    onCreateRoom();
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCode.trim().toUpperCase();
    if (cleaned.length < 4) return;
    sfx.unlock();
    onJoinRoom(cleaned);
  };

  const handleLocal = (mode: GameMode) => {
    sfx.unlock();
    onSelectLocal(mode);
  };

  return (
    <div className="soft-screen">
      <div className="soft-card">
        <div className="title-mascots" aria-hidden="true">
          <div className="mascot mascot-p1">•_•</div>
          <div className="mascot mascot-p2">•_•</div>
        </div>
        <h1 className="soft-title">SMASH CIRCLES</h1>
        <p className="soft-subtitle">2D 플랫폼 난투</p>

        {errorMessage && (
          <div className="soft-error" role="alert">
            {errorMessage}
          </div>
        )}

        <div className="soft-field">
          <input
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

        <button type="button" className="soft-btn soft-btn-dark" onClick={handleCreate}>
          방 만들기
        </button>

        <div className="soft-divider">
          <span>또는 코드로 참가</span>
        </div>

        <form className="soft-join-row" onSubmit={handleJoinSubmit}>
          <input
            type="text"
            className="soft-input soft-code-input"
            value={joinCode}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 6))}
            placeholder="코드 5자리"
            maxLength={6}
            autoComplete="off"
            spellCheck={false}
            aria-label="방 코드"
          />
          <button
            type="submit"
            className="soft-btn soft-btn-blue"
            disabled={joinCode.trim().length < 4}
          >
            방 코드로 참가
          </button>
        </form>

        <div className="soft-sub-links">
          <button
            type="button"
            className="soft-link"
            onClick={() => handleLocal('local2p')}
          >
            로컬 2P
          </button>
          <span className="soft-dot">·</span>
          <button
            type="button"
            className="soft-link"
            onClick={() => handleLocal('ai')}
          >
            1P vs AI
          </button>
        </div>
      </div>
    </div>
  );
}
