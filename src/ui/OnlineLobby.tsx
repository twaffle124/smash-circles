import { useState } from 'react';
import type { LobbyState, PlayerSlot } from '../../server/protocol';
import type { ConnectionStatus } from '../client/network/transport';

interface OnlineLobbyProps {
  connectionStatus: ConnectionStatus;
  lobby: LobbyState | null;
  mySlot: PlayerSlot | null;
  nickname: string;
  errorMessage: string | null;
  onToggleReady: () => void;
  onAddAi: (slot: PlayerSlot) => void;
  onRemoveAi: (slot: PlayerSlot) => void;
  onLeaveRoom: () => void;
}

export function OnlineLobby({
  connectionStatus,
  lobby,
  mySlot,
  nickname,
  errorMessage,
  onToggleReady,
  onAddAi,
  onRemoveAi,
  onLeaveRoom,
}: OnlineLobbyProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!lobby?.code) return;
    try {
      await navigator.clipboard.writeText(lobby.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // 클립보드 권한이 없을 때는 무시
    }
  };

  const myInfo = lobby && mySlot ? lobby.slots[mySlot] : null;
  const connectedCount = lobby
    ? (['p1', 'p2', 'p3', 'p4'] as const).filter((s) => lobby.slots[s].connected).length
    : 0;
  const canReady = connectedCount >= 2;
  const myDisplayName = nickname.trim() || '나';
  const isHost = mySlot === 'p1';

  return (
    <div className="soft-screen">
      <div className="soft-card soft-card-lobby">
        <button
          type="button"
          className="card-close-btn"
          onClick={onLeaveRoom}
          aria-label="방 나가기"
          title="방 나가기"
        >
          ×
        </button>

        <div className="soft-col-brand">
          <div className="title-mascots" aria-hidden="true">
            <div className="mascot mascot-p1">•_•</div>
            <div className="mascot mascot-p2">•_•</div>
          </div>
          <h2 className="soft-title soft-title-sm">SMASH CIRCLES</h2>
          <p className="soft-subtitle">동그라미들의 대결</p>

          {errorMessage && (
            <div className="soft-error" role="alert">
              {errorMessage}
            </div>
          )}

          {lobby && (
            <div className="soft-room-code">
              <div className="soft-room-code-info">
                <span className="soft-room-code-label">방 코드</span>
                <span className="soft-room-code-value">{lobby.code}</span>
              </div>
              <button type="button" className="soft-copy-btn" onClick={handleCopy}>
                {copied ? '복사됨' : '복사'}
              </button>
            </div>
          )}
        </div>

        <div className="soft-col-actions">
          {!lobby ? (
            <div className="soft-waiting-box">
              {connectionStatus === 'reconnecting'
                ? '서버 재접속 시도 중...'
                : '방에 연결하는 중...'}
            </div>
          ) : (
            <>
              <div className="soft-slot-list soft-slot-grid">
                {(['p1', 'p2', 'p3', 'p4'] as const).map((slot, idx, allSlots) => {
                  const info = lobby.slots[slot];
                  const isMe = mySlot === slot;
                  const prevConnected = idx === 0 ? true : lobby.slots[allSlots[idx - 1]].connected;
                  const displayName = !info.connected
                    ? '-'
                    : info.isAi
                      ? 'AI'
                      : isMe
                        ? myDisplayName
                        : info.name || slot.toUpperCase();

                  const statusText = !info.connected
                    ? ''
                    : info.ready
                      ? '준비'
                      : '대기';

                  const showSlotAiAdd =
                    isHost &&
                    lobby.status === 'waiting' &&
                    slot !== 'p1' &&
                    !info.connected &&
                    prevConnected;
                  const showSlotAiRemove =
                    isHost &&
                    lobby.status === 'waiting' &&
                    Boolean(info.isAi);

                  return (
                    <div key={slot} className={`soft-slot-row ${info.connected ? 'is-connected' : ''}`}>
                      <div className="soft-slot-left">
                        <span className={`soft-slot-dot soft-slot-dot-${slot}`} />
                        <span className="soft-slot-label">{slot.toUpperCase()}</span>
                        <span className="soft-slot-name">{displayName}</span>
                      </div>
                      <div className="soft-slot-right">
                        {showSlotAiAdd && (
                          <button type="button" className="slot-mini-btn" onClick={() => onAddAi(slot)}>
                            + AI
                          </button>
                        )}
                        {showSlotAiRemove && (
                          <button type="button" className="slot-mini-btn" onClick={() => onRemoveAi(slot)}>
                            ×
                          </button>
                        )}
                        {!showSlotAiAdd && statusText && (
                          <span className={`soft-ready-text ${info.ready ? 'is-ready' : ''}`}>
                            {statusText}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {lobby.status === 'countdown' && lobby.countdown !== null ? (
                <button
                  type="button"
                  className="soft-btn soft-btn-dark"
                  onClick={onToggleReady}
                >
                  시작까지 {lobby.countdown} · 취소
                </button>
              ) : (
                <button
                  type="button"
                  className={`soft-btn ${myInfo?.ready ? 'soft-btn-muted' : 'soft-btn-dark'}`}
                  onClick={onToggleReady}
                  disabled={!canReady}
                >
                  {!canReady
                    ? '상대방 대기 중 (2~4인)'
                    : myInfo?.ready
                      ? '준비 취소'
                      : '준비 완료'}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
