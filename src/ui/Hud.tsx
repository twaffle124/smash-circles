import type { HudSnapshot } from '../client/loop';

interface HudProps {
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  rttMs?: number | null;
}

const WEAPON_LABELS: Record<string, string> = {
  bat: '방망이',
  slingshot: '새총',
  dryer: '드라이기',
};

const ITEM_LABELS: Record<string, string> = {
  banana: '바나나',
  bomb: '폭탄',
  mushroom: '버섯',
};

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function Hud({ hud, rttMs }: HudProps) {
  if (hud.players.length === 0) return null;
  const isCompact = hud.players.length > 2;

  return (
    <header className={`hud ${isCompact ? 'hud-multi' : ''}`} aria-label="게임 상태">
      {isCompact && (
        <div className="hud-center hud-center-top">
          <div className="hud-timer">{formatTime(hud.elapsedSeconds)}</div>
          {typeof rttMs === 'number' && <span className="ping-pill">{rttMs}ms</span>}
        </div>
      )}

      <div className={isCompact ? 'hud-multi-row' : 'hud-duo-row'}>
        {hud.players.map((p, idx) => {
          const isRight = !isCompact && idx === 1;
          return (
            <div
              key={p.id}
              className={`hud-card ${isCompact ? 'hud-card-compact' : ''} ${isRight ? 'hud-card-right' : ''}`}
              style={{ borderColor: p.accentColor }}
            >
              <div className="hud-top">
                <span className="hud-name" style={{ color: p.accentColor }}>
                  {p.name}
                </span>
                <div className="hud-stocks" aria-label={`남은 목숨 ${p.stocks}`}>
                  {[0, 1, 2].map((i) => (
                    <span
                      key={i}
                      className="stock-dot"
                      style={{
                        backgroundColor: i < p.stocks ? p.color : 'transparent',
                        borderColor: i < p.stocks ? '#1F1E1B' : 'rgba(31,30,27,0.28)',
                      }}
                    />
                  ))}
                </div>
              </div>
              <div className="hud-percent">{p.percent}%</div>
              <div className={`hud-slots ${isRight ? 'hud-slots-right' : ''}`}>
                <span className="slot-tag">
                  {p.weaponType ? `${WEAPON_LABELS[p.weaponType]} ${p.weaponAmmo}` : '주먹'}
                </span>
                {p.itemType && <span className="slot-tag slot-item">{ITEM_LABELS[p.itemType]}</span>}
              </div>
            </div>
          );
        })}

        {!isCompact && (
          <div className="hud-center hud-center-mid">
            <div className="hud-timer">{formatTime(hud.elapsedSeconds)}</div>
            {typeof rttMs === 'number' && <span className="ping-pill">{rttMs}ms</span>}
          </div>
        )}
      </div>
    </header>
  );
}
