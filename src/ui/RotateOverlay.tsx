export function RotateOverlay() {
  return (
    <div className="rotate-overlay" role="dialog" aria-modal="true" aria-label="가로 모드 안내">
      <div className="rotate-card">
        <div className="rotate-icon" aria-hidden="true" />
        <p className="rotate-text">기기를 가로로 돌려주세요</p>
      </div>
    </div>
  );
}
