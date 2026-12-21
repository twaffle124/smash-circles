import type { Platform } from './types';
import { WORLD_WIDTH } from './constants';

/**
 * 스테이지 구성:
 * - 넓은 메인 바닥 (solid) 1개
 * - 좌/우 2층 원웨이 발판 (oneway) 2개
 * - 중앙 3층 원웨이 발판 (oneway) 1개
 */
export function createStagePlatforms(): Platform[] {
  const mainW = 860;
  const sideW = 240;
  const topW = 250;

  return [
    {
      id: 'main-ground',
      x: (WORLD_WIDTH - mainW) / 2,
      y: 560,
      w: mainW,
      h: 44,
      kind: 'solid',
    },
    {
      id: 'left-mid',
      x: 245,
      y: 410,
      w: sideW,
      h: 22,
      kind: 'oneway',
    },
    {
      id: 'right-mid',
      x: WORLD_WIDTH - 245 - sideW,
      y: 410,
      w: sideW,
      h: 22,
      kind: 'oneway',
    },
    {
      id: 'center-top',
      x: (WORLD_WIDTH - topW) / 2,
      y: 268,
      w: topW,
      h: 22,
      kind: 'oneway',
    },
  ];
}
