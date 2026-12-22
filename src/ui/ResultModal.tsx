interface ResultModalProps {
  winnerName: string | null;
  subtitle?: string | null;
  rematchLabel?: string;
  rematchDisabled?: boolean;
  onRematch: () => void;
  onBackToMenu: () => void;
}

export function ResultModal({
  winnerName,
  subtitle,
  onBackToMenu,
}: ResultModalProps) {
  return (
    <div className="result-backdrop" role="dialog" aria-modal="true" aria-label="경기 결과">
      <div className="result-card">
        <div className="result-label">경기 종료</div>
        <h2 className="result-winner">
          {winnerName ? `${winnerName} 승리` : '무승부'}
        </h2>
        {subtitle && <p className="result-sub">{subtitle}</p>}
        <div className="result-actions">
          <button type="button" className="primary-btn full-btn" onClick={onBackToMenu}>
            돌아가기
          </button>
        </div>
      </div>
    </div>
  );
}
