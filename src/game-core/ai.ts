import type { GameState, InputFrame } from './types';
import { WORLD_WIDTH } from './constants';

/**
 * 1P vs AI 모드용 봇 입력 생성기 (2단계 보완).
 * - 장외 시 메인 바닥 중앙 방향으로 자연스럽게 복귀 + 점프 타이밍 분산
 * - 상자 낙하/착지 시 발판 이동으로 접근
 * - 상대와의 높이 차이에 따라 원웨이 점프 통과 및 하강 활용
 */
export function computeAiInput(state: GameState, aiId: string): InputFrame {
  const ai = state.players.find((p) => p.id === aiId);

  // 가장 가까운 생존 플레이어를 타겟팅 (3~4인 난투에서 1P 다구리 방지)
  let foe = null;
  if (ai) {
    let bestDist = Infinity;
    for (const p of state.players) {
      if (p.id === aiId || !p.alive) continue;
      const d = Math.hypot(p.pos.x - ai.pos.x, p.pos.y - ai.pos.y);
      if (d < bestDist) {
        bestDist = d;
        foe = p;
      }
    }
  }

  const empty: InputFrame = {
    tick: state.tick,
    moveX: 0,
    jump: false,
    jumpPressed: false,
    dropDown: false,
    attack: false,
    useItem: false,
  };

  if (!ai || !ai.alive) return empty;

  let moveX: -1 | 0 | 1 = 0;
  let jumpPressed = false;
  let dropDown = false;
  let attack = false;
  let useItem = false;

  const mainLeft = 225;
  const mainRight = WORLD_WIDTH - 225;
  const offStageLeft = ai.pos.x < mainLeft;
  const offStageRight = ai.pos.x > mainRight;

  // 1) 장외 복귀 최우선
  if (offStageLeft || offStageRight) {
    moveX = offStageLeft ? 1 : -1;
    const tooLow = ai.pos.y > 490;
    const falling = ai.vel.y > 60;
    if ((tooLow && falling && ai.jumpsLeft > 0) || (ai.pos.y > 575 && ai.jumpsLeft > 0)) {
      jumpPressed = true;
    }
    return {
      tick: state.tick,
      moveX,
      jump: jumpPressed,
      jumpPressed,
      dropDown: false,
      attack: false,
      useItem: false,
    };
  }

  // 2) 아이템 보유 시 적절한 거리에서 사용
  if (ai.item && foe) {
    const dist = Math.hypot(foe.pos.x - ai.pos.x, foe.pos.y - ai.pos.y);
    if (ai.item === 'mushroom') {
      useItem = true;
    } else if (ai.item === 'banana' && ai.grounded && dist < 240 && state.tick % 40 === 0) {
      useItem = true;
    } else if (ai.item === 'bomb' && dist > 150 && dist < 500 && state.tick % 22 === 0) {
      moveX = foe.pos.x > ai.pos.x ? 1 : -1;
      useItem = true;
    }
  }

  // 3) 가까운 상자 접근 (무기나 아이템이 없을 때 우선)
  let targetCrate = null;
  if ((!ai.weapon || !ai.item) && state.crates.length > 0) {
    let bestDist = Infinity;
    for (const c of state.crates) {
      if (c.pos.x < 180 || c.pos.x > WORLD_WIDTH - 180) continue;
      const d = Math.hypot(c.pos.x - ai.pos.x, c.pos.y - ai.pos.y);
      if (d < bestDist) {
        bestDist = d;
        targetCrate = c;
      }
    }
  }

  if (targetCrate) {
    const dx = targetCrate.pos.x - ai.pos.x;
    const dy = targetCrate.pos.y - ai.pos.y;
    if (Math.abs(dx) > 18) {
      moveX = dx > 0 ? 1 : -1;
    }
    if (dy < -70 && ai.grounded && Math.abs(dx) < 220 && state.tick % 16 === 0) {
      jumpPressed = true;
    } else if (dy > 90 && ai.grounded && ai.pos.y < 510 && state.tick % 24 === 0) {
      dropDown = true;
    }
  } else if (foe) {
    // 4) 상대 추적, 발판 이동, 공격
    const dx = foe.pos.x - ai.pos.x;
    const dy = foe.pos.y - ai.pos.y;
    const absDx = Math.abs(dx);

    const engageRange =
      ai.weapon?.type === 'dryer'
        ? 190
        : ai.weapon?.type === 'slingshot'
          ? 360
          : ai.weapon?.type === 'bat'
            ? 92
            : 58;

    if (absDx > engageRange * 0.72) {
      moveX = dx > 0 ? 1 : -1;
    } else {
      moveX = dx >= 0 ? 1 : -1;
      if (Math.abs(dy) < 66) {
        attack = ai.weapon?.type === 'dryer' ? true : state.tick % 14 < 3;
      }
    }

    // 위층 발판으로 점프 / 아래층으로 원웨이 하강
    if (dy < -85 && ai.grounded && state.tick % 20 === 0) {
      jumpPressed = true;
    } else if (dy < -140 && !ai.grounded && ai.vel.y > 0 && ai.jumpsLeft > 0) {
      jumpPressed = true;
    } else if (dy > 105 && ai.grounded && ai.pos.y < 510 && state.tick % 26 === 0) {
      dropDown = true;
    }

    // 가장자리 낙하 방지를 위해 반대쪽으로 방향 전환
    if (ai.pos.x < mainLeft + 36 && moveX === -1) moveX = 1;
    if (ai.pos.x > mainRight - 36 && moveX === 1) moveX = -1;
  }

  // 추락 중이면 복귀 점프
  if (ai.pos.y > 535 && ai.vel.y > 100 && ai.jumpsLeft > 0) {
    jumpPressed = true;
  }

  return {
    tick: state.tick,
    moveX,
    jump: jumpPressed,
    jumpPressed,
    dropDown,
    attack,
    useItem,
  };
}
