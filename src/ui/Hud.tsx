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

export function Hud({ hud, muted, onToggleMute, rttMs }: HudProps) {
  const [p1, p2] = hud.players;
  if (!p1 || !p2) return null;

  return (
    <header className="hud" aria-label="게임 상태">
      <div className="hud-card" style={{ borderColor: p1.accentColor }}>
        <div className="hud-top">
          <span className="hud-name" style={{ color: p1.accentColor }}>
            {p1.name}
          </span>
          <div className="hud-stocks" aria-label={`남은 목숨 ${p1.stocks}`}>
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="stock-dot"
                style={{
                  backgroundColor: i < p1.stocks ? p1.color : 'transparent',
                  borderColor: i < p1.stocks ? '#1F1E1B' : 'rgba(31,30,27,0.28)',
                }}
              />
            ))}
          </div>
        </div>
        <div className="hud-percent">{p1.percent}%</div>
        <div className="hud-slots">
          <span className="slot-tag">
            {p1.weaponType ? `${WEAPON_LABELS[p1.weaponType]} ${p1.weaponAmmo}` : '주먹'}
          </span>
          {p1.itemType && <span className="slot-tag slot-item">{ITEM_LABELS[p1.itemType]}</span>}
        </div>
      </div>

      <div className="hud-center">
        <div className="hud-timer">{formatTime(hud.elapsedSeconds)}</div>
        <div className="hud-controls-row">
          <button
            type="button"
            className="mute-btn"
            onClick={onToggleMute}
            aria-label={muted ? '음소거 해제' : '음소거'}
          >
            {muted ? '음소거' : '소리 ON'}
          </button>
          {typeof rttMs === 'number' && <span className="ping-pill">{rttMs}ms</span>}
        </div>
      </div>

      <div className="hud-card hud-card-right" style={{ borderColor: p2.accentColor }}>
        <div className="hud-top">
          <div className="hud-stocks" aria-label={`남은 목숨 ${p2.stocks}`}>
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="stock-dot"
                style={{
                  backgroundColor: i < p2.stocks ? p2.color : 'transparent',
                  borderColor: i < p2.stocks ? '#1F1E1B' : 'rgba(31,30,27,0.28)',
                }}
              />
            ))}
          </div>
          <span className="hud-name" style={{ color: p2.accentColor }}>
            {p2.name}
          </span>
        </div>
        <div className="hud-percent">{p2.percent}%</div>
        <div className="hud-slots hud-slots-right">
          {p2.itemType && <span className="slot-tag slot-item">{ITEM_LABELS[p2.itemType]}</span>}
          <span className="slot-tag">
            {p2.weaponType ? `${WEAPON_LABELS[p2.weaponType]} ${p2.weaponAmmo}` : '주먹'}
          </span>
        </div>
      </div>
    </header>
  );
}
