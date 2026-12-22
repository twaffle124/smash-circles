import { useEffect, useRef, useState } from 'react';
import type { GameMode, GameState } from './game-core/types';
import { GameController, type HudSnapshot } from './client/loop';
import { OnlineGameController } from './client/onlineLoop';
import {
  OnlineTransport,
  type ConnectionStatus,
} from './client/network/transport';
import type { LobbyState, PlayerSlot } from '../server/protocol';
import { sfx } from './client/audio/sfx';
import { useDeviceState } from './utils/device';
import { Hud } from './ui/Hud';
import { ItemIcon, TouchControls, WeaponAmmoRing, WeaponIcon } from './ui/TouchControls';
import { RotateOverlay } from './ui/RotateOverlay';
import { TitleScreen } from './ui/TitleScreen';
import { OnlineLobby } from './ui/OnlineLobby';
import { ResultModal } from './ui/ResultModal';

type AppScreen = 'title' | 'local' | 'online_lobby' | 'online_match';

export function App() {
  const [screen, setScreen] = useState<AppScreen>('title');
  const [localMode, setLocalMode] = useState<GameMode>('local2p');
  const [localSlots, setLocalSlots] = useState<PlayerSlot[]>(['p1', 'p2']);
  const [returnToLobby, setReturnToLobby] = useState(false);
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [muted, setMuted] = useState(() => sfx.isMuted());
  const [nickname, setNickname] = useState(() => {
    try {
      return localStorage.getItem('smash_nickname') || '플레이어';
    } catch {
      return '플레이어';
    }
  });

  const handleNicknameChange = (name: string) => {
    setNickname(name);
    try {
      localStorage.setItem('smash_nickname', name);
    } catch {
      // ignore
    }
  };

  // 온라인 상태
  const [connStatus, setConnStatus] = useState<ConnectionStatus>('disconnected');
  const [rttMs, setRttMs] = useState<number | null>(null);
  const [lobby, setLobby] = useState<LobbyState | null>(null);
  const [mySlot, setMySlot] = useState<PlayerSlot | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [disconnectNotice, setDisconnectNotice] = useState<string | null>(null);
  const [initialOnlineState, setInitialOnlineState] = useState<GameState | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const localCtrlRef = useRef<GameController | null>(null);
  const onlineCtrlRef = useRef<OnlineGameController | null>(null);
  const transportRef = useRef<OnlineTransport | null>(null);

  const { isTouch, isPortrait } = useDeviceState();
  const shouldShowRotate = isTouch && isPortrait;

  const toggleMute = () => {
    const next = !muted;
    sfx.setMuted(next);
    setMuted(next);
  };

  // --- 로컬 대전 라이프사이클 ---
  useEffect(() => {
    if (screen !== 'local' || !canvasRef.current) return;

    const controller = new GameController(
      canvasRef.current,
      localMode,
      setHud,
      localSlots,
      { p1: nickname.trim() || '1P' },
    );
    localCtrlRef.current = controller;
    controller.start();

    const handleResize = () => controller.resize();
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      controller.stop();
      localCtrlRef.current = null;
    };
  }, [screen, localMode]);

  useEffect(() => {
    localCtrlRef.current?.setOrientationPaused(shouldShowRotate);
  }, [shouldShowRotate]);

  // --- 온라인 매치 라이프사이클 ---
  useEffect(() => {
    if (
      screen !== 'online_match' ||
      !canvasRef.current ||
      !mySlot ||
      !initialOnlineState ||
      !transportRef.current
    ) {
      return;
    }

    const ctrl = new OnlineGameController(
      canvasRef.current,
      mySlot,
      initialOnlineState,
      transportRef.current,
      setHud,
    );
    onlineCtrlRef.current = ctrl;
    ctrl.start();

    const handleResize = () => ctrl.resize();
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      ctrl.stop();
      onlineCtrlRef.current = null;
    };
  }, [screen, mySlot, initialOnlineState]);

  // --- 온라인 WebSocket 트랜스포트 관리 ---
  const ensureTransport = (): OnlineTransport => {
    if (!transportRef.current) {
      const transport = new OnlineTransport();
      transport.setCallbacks({
        onStatusChange: (status) => {
          setConnStatus(status);
          if (status === 'reconnecting') {
            setOnlineError('서버와의 연결이 끊어졌습니다. 재접속을 시도 중입니다...');
          } else if (status === 'connected') {
            setOnlineError(null);
          }
        },
        onRttChange: (rtt) => setRttMs(rtt),
        onMessage: (msg) => {
          if (msg.type === 'room_joined') {
            setOnlineError(null);
            setDisconnectNotice(null);
            setMySlot(msg.slot);
            setLobby(msg.lobby);
            transport.setName(localStorage.getItem('smash_nickname') || '플레이어');
          } else if (msg.type === 'room_error') {
            setOnlineError(msg.message);
          } else if (msg.type === 'lobby_update') {
            setLobby(msg.lobby);
          } else if (msg.type === 'match_start') {
            setDisconnectNotice(null);
            setOnlineError(null);
            setInitialOnlineState(msg.state);
            onlineCtrlRef.current?.resetMatch(msg.state);
            setScreen('online_match');
          } else if (msg.type === 'snapshot') {
            onlineCtrlRef.current?.onServerSnapshot(
              msg.serverTick,
              msg.state,
              msg.events,
              msg.lastProcessedSeq ?? msg.ackSeq,
            );
          } else if (msg.type === 'opponent_disconnected') {
            setDisconnectNotice(msg.message);
            setHud((prev) =>
              prev
                ? {
                    ...prev,
                    phase: 'ended',
                    winnerId: msg.winnerSlot,
                    winnerName: msg.winnerSlot === 'p1' ? '1P' : msg.winnerSlot === 'p2' ? '2P' : null,
                  }
                : prev,
            );
          }
        },
      });
      transportRef.current = transport;
    }
    return transportRef.current;
  };

  const enterOnlineCreate = () => {
    setOnlineError(null);
    setDisconnectNotice(null);
    setLobby(null);
    setMySlot(null);
    setScreen('online_lobby');
    const t = ensureTransport();
    t.createRoom();
  };

  const enterOnlineJoin = (code: string) => {
    setOnlineError(null);
    setDisconnectNotice(null);
    setLobby(null);
    setMySlot(null);
    setScreen('online_lobby');
    const t = ensureTransport();
    t.joinRoom(code);
  };

  const exitOnlineToTitle = () => {
    transportRef.current?.leaveRoom();
    transportRef.current?.disconnect();
    transportRef.current = null;
    setLobby(null);
    setMySlot(null);
    setHud(null);
    setRttMs(null);
    setOnlineError(null);
    setDisconnectNotice(null);
    setInitialOnlineState(null);
    setScreen('title');
  };

  if (screen === 'title') {
    return (
      <div className="app-root">
        <TitleScreen
          nickname={nickname}
          onNicknameChange={handleNicknameChange}
          onCreateRoom={enterOnlineCreate}
          onJoinRoom={enterOnlineJoin}
          onSelectLocal={(mode) => {
            setLocalSlots(['p1', 'p2']);
            setReturnToLobby(false);
            setLocalMode(mode);
            setHud(null);
            setScreen('local');
          }}
          errorMessage={onlineError}
        />
        {shouldShowRotate && <RotateOverlay />}
      </div>
    );
  }

  if (screen === 'online_lobby') {
    return (
      <div className="app-root">
        <OnlineLobby
          connectionStatus={connStatus}
          lobby={lobby}
          mySlot={mySlot}
          nickname={nickname}
          errorMessage={onlineError}
          onToggleReady={() => {
            if (!lobby || !mySlot) return;
            // 상대가 AI만 있을 때는 원격 서버 없이 로컬 game-core로 즉시 실행 (0ms 지연)
            const otherHumans = (['p1', 'p2', 'p3', 'p4'] as const).some(
              (s) => s !== mySlot && lobby.slots[s].connected && !lobby.slots[s].isAi,
            );
            const activeAiSlots = (['p1', 'p2', 'p3', 'p4'] as const).filter(
              (s) => lobby.slots[s].connected && (s === mySlot || lobby.slots[s].isAi),
            );
            if (!otherHumans && activeAiSlots.length >= 2) {
              setReturnToLobby(true);
              setLocalSlots(activeAiSlots);
              setLocalMode('ai');
              setHud(null);
              setScreen('local');
              return;
            }
            setReturnToLobby(false);
            const current = lobby.slots[mySlot].ready;
            ensureTransport().setReady(!current);
          }}
          onAddAi={(slot) => ensureTransport().addAi(slot)}
          onRemoveAi={(slot) => ensureTransport().removeAi(slot)}
          onLeaveRoom={exitOnlineToTitle}
        />
        {shouldShowRotate && <RotateOverlay />}
      </div>
    );
  }

  const isOnline = screen === 'online_match';
  const activeTouch = isOnline ? onlineCtrlRef.current?.touch : localCtrlRef.current?.touch;
  const myRematchWanted = Boolean(isOnline && lobby && mySlot && lobby.slots[mySlot].rematchWanted);
  const opponentLeft = Boolean(isOnline && (disconnectNotice || lobby?.status === 'opponent_left'));

  return (
    <div className="app-root">
      <canvas ref={canvasRef} className="game-canvas" />
      {hud && (
        <Hud
          hud={hud}
          muted={muted}
          onToggleMute={toggleMute}
          rttMs={isOnline ? rttMs : null}
        />
      )}

      {hud?.banner && hud.phase === 'playing' && (
        <div className="banner-overlay" aria-live="polite">
          <span className="banner-text">{hud.banner}</span>
        </div>
      )}

      {isTouch && activeTouch && hud?.phase === 'playing' && (() => {
        const me = hud.players.find((p) => p.id === (isOnline ? mySlot : 'p1'));
        return (
          <TouchControls
            touchState={activeTouch}
            weaponType={me?.weaponType ?? null}
            weaponAmmo={me?.weaponAmmo ?? 0}
            weaponMaxAmmo={me?.weaponMaxAmmo ?? 0}
            itemType={me?.itemType ?? null}
          />
        );
      })()}

      {!isTouch && hud?.phase === 'playing' && (() => {
        const me = hud.players.find((p) => p.id === (isOnline ? mySlot : 'p1'));
        if (!me || (!me.weaponType && !me.itemType)) return null;
        return (
          <div className="pc-loadout-dock" aria-label="내 무기 및 아이템">
            {me.itemType && (
              <div className="pc-loadout-slot" title="아이템">
                <ItemIcon type={me.itemType} />
              </div>
            )}
            {me.weaponType && (
              <div className="pc-loadout-slot" title="무기">
                {me.weaponMaxAmmo > 0 && (
                  <WeaponAmmoRing
                    weaponType={me.weaponType}
                    ammo={me.weaponAmmo}
                    maxAmmo={me.weaponMaxAmmo}
                  />
                )}
                <WeaponIcon type={me.weaponType} />
              </div>
            )}
          </div>
        );
      })()}

      {isOnline && connStatus === 'reconnecting' && (
        <div className="result-backdrop" role="dialog" aria-modal="true">
          <div className="result-card">
            <div className="result-label">네트워크 연결 끊김</div>
            <h2 className="result-winner">재접속 시도 중...</h2>
            <p className="result-sub">서버와 다시 연결을 시도하고 있습니다.</p>
            <div className="result-actions">
              <button
                type="button"
                className="secondary-btn"
                onClick={exitOnlineToTitle}
              >
                로비로 복귀
              </button>
            </div>
          </div>
        </div>
      )}

      {hud?.phase === 'ended' && connStatus !== 'reconnecting' && (
        <ResultModal
          winnerName={hud.winnerName}
          subtitle={disconnectNotice}
          rematchLabel={
            isOnline
              ? myRematchWanted
                ? '상대 대기 중...'
                : '다시 하기'
              : '다시 하기'
          }
          rematchDisabled={opponentLeft}
          onRematch={() => {
            if (isOnline) {
              ensureTransport().requestRematch();
            } else {
              localCtrlRef.current?.restart(localMode);
            }
          }}
          onBackToMenu={() => {
            if (isOnline || returnToLobby) {
              setHud(null);
              setDisconnectNotice(null);
              setReturnToLobby(false);
              setScreen('online_lobby');
            } else {
              setHud(null);
              setScreen('title');
            }
          }}
        />
      )}

      {shouldShowRotate && <RotateOverlay />}
    </div>
  );
}
