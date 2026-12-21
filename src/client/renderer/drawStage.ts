import type { Platform } from '../../game-core/types';
import { WORLD_HEIGHT, WORLD_WIDTH } from '../../game-core/constants';
import { createPaperTexture, fillCrayonRect } from './crayonStyle';

/**
 * 배경(종이 노이즈) + 검정 크레파스 스테이지를 오프스크린 캔버스에 1회 캐싱
 */
export function createStageCache(platforms: Platform[]): HTMLCanvasElement {
  const canvas = createPaperTexture(WORLD_WIDTH, WORLD_HEIGHT);
  const ctx = canvas.getContext('2d')!;

  platforms.forEach((plat, idx) => {
    const isOneway = plat.kind === 'oneway';
    fillCrayonRect(ctx, plat.x, plat.y, plat.w, plat.h, 100 + idx * 31, isOneway);
  });

  return canvas;
}
