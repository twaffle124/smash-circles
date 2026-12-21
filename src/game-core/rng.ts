/**
 * 시드 기반 결정론적 PRNG (Mulberry32).
 * Math.random()을 전혀 사용하지 않으므로 서버/리플레이 동기화에 안전합니다.
 */
export function nextRandom(state: { rngState: number }): number {
  let t = (state.rngState + 0x6d2b79f5) | 0;
  state.rngState = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randomRange(
  state: { rngState: number },
  min: number,
  max: number,
): number {
  return min + (max - min) * nextRandom(state);
}

export function randomInt(
  state: { rngState: number },
  min: number,
  maxInclusive: number,
): number {
  return Math.floor(randomRange(state, min, maxInclusive + 1));
}
