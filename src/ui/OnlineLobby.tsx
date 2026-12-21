import { useState } from 'react';
import type { LobbyState, PlayerSlot } from '../../server/protocol';
import type { ConnectionStatus } from '../client/network/transport';

interface OnlineLobbyProps {
  connectionStatus: ConnectionStatus;
  rttMs: number | null;
  lobby: LobbyState | null;
  mySlot: PlayerSlot | null;
  errorMessage: string | null;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onToggleReady: () => void;
  onLeaveRoom: () => void;
  onBackToTitle: () => void;
}

export function OnlineLobby({
  connectionStatus,
  rttMs,
  lobby,
  mySlot,
  errorMessage,
  onCreateRoom,
  onJoinRoom,
  onToggleReady,
  onLeaveRoom,
  onBackToTitle,
}: OnlineLobbyProps) {
  const [joinCode, setJoinCode] = useState('');
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!lobby?.code) return;
    try {
      await navigator.clipboard.writeText(lobby.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // 클립보드 권한이 없을 때는 조용히 무시
    }
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onJoinRoom(joinCode);
  };

  const statusLabel =
    connectionStatus === 'connected'
      ? rttMs !== null
        ? `연결됨 (${rttMs}ms)`
        : '연결됨'
      : connectionStatus === 'reconnecting'
        ? '서버 재접속 시도 중...'
        : connectionStatus === 'connecting'
          ? '서버 연결 중...'
          : '연결 안 됨';

  const myInfo = lobby && mySlot ? lobby.slots[mySlot] : null;
  const bothConnected = Boolean(lobby?.slots.p1.connected && lobby?.slots.p2.connected);

  return (
    <div className="title-screen">
      <div className="title-card lobby-card">
        <div className="lobby-header">
          <h2 className="lobby-title">온라인 대전 (1v1)</h2>
          <span className={`conn-pill conn-${connectionStatus}`}>{statusLabel}</span>
        </div>

        {errorMessage && (
          <div className="lobby-error" role="alert">
            {errorMessage}
          </div>
        )}

        {!lobby ? (
          <>
            <p className="lobby-desc">
              방을 만들어 코드를 공유하거나, 친구의 4~6자리 코드를 입력해 참가하세요.
            </p>
            <div className="lobby-create-row">
              <button
                type="button"
                className="primary-btn full-btn"
                onClick={onCreateRoom}
                disabled={connectionStatus === 'reconnecting'}
              >
                새 방 만들기
              </button>
            </div>

            <form className="lobby-join-form" onSubmit={handleJoinSubmit}>
              <input
                type="text"
                className="code-input"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 6))}
                placeholder="방 코드 입력 (예: A7K3P)"
                maxLength={6}
                autoComplete="off"
                spellCheck={false}
              />
              <button
                type="submit"
                className="secondary-btn"
                disabled={joinCode.trim().length < 4}
              >
                참가하기
              </button>
            </form>

            <div className="lobby-footer">
              <button type="button" className="text-btn" onClick={onBackToTitle}>
                타이틀로 돌아가기
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="room-code-box">
              <div>
                <div className="room-code-label">방 코드</div>
                <div className="room-code-value">{lobby.code}</div>
              </div>
              <button type="button" className="secondary-btn copy-btn" onClick={handleCopy}>
                {copied ? '복사됨!' : '코드 복사'}
              </button>
            </div>

            <div className="slot-list">
              {(['p1', 'p2'] as const).map((slot) => {
                const info = lobby.slots[slot];
                const isMe = mySlot === slot;
                return (
                  <div
                    key={slot}
                    className={`slot-row ${info.connected ? 'is-connected' : ''} ${isMe ? 'is-me' : ''}`}
                  >
                    <div className="slot-left">
                      <span className={`slot-badge slot-badge-${slot}`}>
                        {slot === 'p1' ? '1P' : '2P'}
                      </span>
                      <span className="slot-who">
                        {info.connected ? (isMe ? '나' : '상대방') : '대기 중...'}
                      </span>
                    </div>
                    <span className={`ready-pill ${info.ready ? 'is-ready' : ''}`}>
                      {info.connected ? (info.ready ? '준비 완료' : '준비 전') : '-'}
                    </span>
                  </div>
                );
              })}
            </div>

            {lobby.status === 'countdown' && lobby.countdown !== null ? (
              <div className="countdown-box">시작까지 {lobby.countdown}...</div>
            ) : (
              <div className="lobby-actions">
                <button
                  type="button"
                  className={myInfo?.ready ? 'secondary-btn full-btn' : 'primary-btn full-btn'}
                  onClick={onToggleReady}
                  disabled={!bothConnected}
                >
                  {!bothConnected
                    ? '상대방 입장을 기다리는 중...'
                    : myInfo?.ready
                      ? '준비 취소'
                      : '준비 완료'}
                </button>
              </div>
            )}

            <div className="lobby-footer">
              <button type="button" className="text-btn" onClick={onLeaveRoom}>
                방 나가기
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
