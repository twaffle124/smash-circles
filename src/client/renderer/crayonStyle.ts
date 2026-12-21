import { BACKGROUND_COLOR, INK_COLOR } from '../../game-core/constants';

/**
 * 결정론적 해시(렌더러의 크레파스 떨림/노이즈 전용, 시뮬레이션 무관)
 */
export function hash2D(x: number, y: number, seed = 42): number {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/**
 * 웜 오프화이트(#F7F6F2) + 자연스러운 종이 노이즈 오프스크린 캔버스 생성 (1회 캐싱)
 */
export function createPaperTexture(w: number, h: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = BACKGROUND_COLOR;
  ctx.fillRect(0, 0, w, h);

  // 아주 은은한 종이 얼룩/결 (매 프레임 그리지 않아 깜빡임 없음)
  for (let i = 0; i < 48; i++) {
    const cx = hash2D(i, 5, 19) * w;
    const cy = hash2D(i, 6, 23) * h;
    const rad = 90 + hash2D(i, 7, 31) * 180;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
    grad.addColorStop(0, 'rgba(218, 211, 194, 0.06)');
    grad.addColorStop(1, 'rgba(218, 211, 194, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // 가벼운 종이 입자/점
  for (let i = 0; i < 5200; i++) {
    const x = hash2D(i, 1, 7) * w;
    const y = hash2D(i, 2, 13) * h;
    const alpha = 0.015 + hash2D(i, 3, 29) * 0.028;
    const size = hash2D(i, 4, 37) > 0.72 ? 2 : 1;
    ctx.fillStyle =
      i % 3 === 0 ? `rgba(255,255,255,${alpha * 1.4})` : `rgba(80,72,58,${alpha})`;
    ctx.fillRect(x, y, size, size);
  }

  // 미세한 가로 섬유결
  ctx.strokeStyle = 'rgba(110, 102, 86, 0.02)';
  ctx.lineWidth = 1;
  for (let y = 0; y < h; y += 5) {
    const jitter = (hash2D(y, 9, 101) - 0.5) * 4;
    ctx.beginPath();
    ctx.moveTo(0, y + jitter);
    ctx.lineTo(w, y - jitter * 0.5);
    ctx.stroke();
  }

  return canvas;
}

/**
 * 손으로 그린 듯 약간 떨리는 크레파스 사각형 경로 그리기
 */
export function traceWobblyRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  amp = 2.0,
  seed = 1,
): void {
  const step = 18;
  ctx.beginPath();

  const topSteps = Math.max(2, Math.round(w / step));
  const sideSteps = Math.max(2, Math.round(h / step));

  for (let i = 0; i <= topSteps; i++) {
    const t = i / topSteps;
    const px = x + w * t;
    const py = y + (hash2D(i, 1, seed) - 0.5) * amp * 2;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  for (let i = 1; i <= sideSteps; i++) {
    const t = i / sideSteps;
    const px = x + w + (hash2D(i, 2, seed) - 0.5) * amp * 2;
    const py = y + h * t;
    ctx.lineTo(px, py);
  }
  for (let i = 1; i <= topSteps; i++) {
    const t = i / topSteps;
    const px = x + w * (1 - t);
    const py = y + h + (hash2D(i, 3, seed) - 0.5) * amp * 2;
    ctx.lineTo(px, py);
  }
  for (let i = 1; i < sideSteps; i++) {
    const t = i / sideSteps;
    const px = x + (hash2D(i, 4, seed) - 0.5) * amp * 2;
    const py = y + h * (1 - t);
    ctx.lineTo(px, py);
  }

  ctx.closePath();
}

/**
 * 검정 크레파스 질감의 채우기 + 거친 외곽선 (오프스크린 캐시 전용)
 */
export function fillCrayonRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  seed: number,
  isOneway: boolean,
): void {
  // 아주 옅은 바닥 하단 그림자
  ctx.save();
  ctx.fillStyle = 'rgba(31, 30, 27, 0.08)';
  traceWobblyRect(ctx, x + 3, y + 5, w, h, 1.5, seed + 51);
  ctx.fill();
  ctx.restore();

  ctx.save();
  traceWobblyRect(ctx, x, y, w, h, isOneway ? 1.8 : 2.5, seed);
  ctx.fillStyle = INK_COLOR;
  ctx.fill();

  // 크레파스 결이 살아있는 가로 스크래치 + 약간의 대각선 빗금
  ctx.clip();
  for (let i = 0; i < w * 1.1; i++) {
    const sx = x + hash2D(i, 11, seed) * w;
    const sy = y + hash2D(i, 12, seed) * h;
    const sw = 4 + hash2D(i, 13, seed) * 16;
    const sh = 1 + hash2D(i, 14, seed) * 1.5;
    ctx.fillStyle = `rgba(247, 246, 242, ${0.05 + hash2D(i, 15, seed) * 0.14})`;
    ctx.fillRect(sx, sy, sw, sh);
  }

  // 거친 크레파스 테두리 점박이 질감
  for (let i = 0; i < w * 0.45; i++) {
    const gx = x + hash2D(i, 21, seed) * w;
    const gy = y + (hash2D(i, 22, seed) > 0.5 ? hash2D(i, 23, seed) * 4 : h - hash2D(i, 23, seed) * 4);
    ctx.fillStyle = 'rgba(247, 246, 242, 0.18)';
    ctx.fillRect(gx, gy, 2, 2);
  }

  // 원웨이 발판은 상단 하이라이트 얇은 선으로 명확히 구분
  if (isOneway) {
    ctx.fillStyle = 'rgba(247, 246, 242, 0.28)';
    ctx.fillRect(x, y + 2, w, 3);
  }
  ctx.restore();

  // 거친 외곽선 2겹
  ctx.save();
  ctx.strokeStyle = INK_COLOR;
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  traceWobblyRect(ctx, x, y, w, h, isOneway ? 2.1 : 2.8, seed + 7);
  ctx.stroke();

  ctx.globalAlpha = 0.42;
  ctx.lineWidth = 1.4;
  traceWobblyRect(ctx, x - 0.9, y + 0.7, w + 1.8, h - 0.5, 2.4, seed + 19);
  ctx.stroke();
  ctx.restore();
}
