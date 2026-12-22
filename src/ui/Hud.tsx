import type { HudSnapshot } from '../client/loop';

interface HudProps {
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  rttMs?: number | null;
}

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getPercentColor(percent: number): string {
  if (percent >= 120) return '#B82921';
  if (percent >= 80) return '#D94E2A';
  if (percent >= 40) return '#C47D18';
  return '#1F1E1B';
}

export function Hud({ hud, rttMs }: HudProps) {
  if (hud.players.length === 0) return null;

  return (
    <>
      <div className="hud-top-bar" aria-label="타이머">
        <div className="hud-timer-pill">
          <span className="hud-timer-text">{formatTime(hud.elapsedSeconds)}</span>
          {typeof rttMs === 'number' && <span className="hud-ping-inline">{rttMs}ms</span>}
        </div>
      </div>

      <footer className="hud-bottom-dock" aria-label="플레이어 상태">
        {hud.players.map((p) => (
          <div key={p.id} className="smash-plate" style={{ borderBottomColor: p.accentColor }}>
            <div className="smash-plate-head">
              <div
                className="smash-mini-avatar"
                style={{ backgroundColor: p.color }}
                aria-hidden="true"
              >
                •_•
              </div>
              <div className="smash-plate-meta">
                <span className="smash-plate-name" style={{ color: p.accentColor }}>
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
            </div>

            <div
              className="smash-plate-percent"
              style={{ color: p.stocks <= 0 ? 'rgba(31,30,27,0.35)' : getPercentColor(p.percent) }}
            >
              {p.stocks <= 0 ? (
                '-'
              ) : (
                <>
                  {p.percent}
                  <span className="smash-plate-unit">%</span>
                </>
              )}
            </div>
          </div>
        ))}
      </footer>
    </>
  );
}
