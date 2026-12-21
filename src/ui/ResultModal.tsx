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
  rematchLabel = '다시 하기',
  rematchDisabled = false,
  onRematch,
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
          {!rematchDisabled && (
            <button type="button" className="primary-btn" onClick={onRematch}>
              {rematchLabel}
            </button>
          )}
          <button type="button" className="secondary-btn" onClick={onBackToMenu}>
            모드 선택
          </button>
        </div>
      </div>
    </div>
  );
}
