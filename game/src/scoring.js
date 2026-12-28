// Curling rules that decide ends: house scoring, hammer rotation, hog-line
// and free-guard-zone enforcement, and out-of-play removal.

import { SHEET } from './config.js';

export function distToButton(s) {
  return Math.hypot(s.x - SHEET.buttonX, s.y);
}

export function inHouse(s) {
  return !s.removed && distToButton(s) <= SHEET.houseR + SHEET.stoneR;
}

// Stones in the house sorted by distance; the counting ones belong to the
// team of the closest stone and beat every opposing stone.
export function countingStones(stones) {
  const inPlay = stones.filter(inHouse).sort((a, b) => distToButton(a) - distToButton(b));
  if (!inPlay.length) return { team: -1, stones: [], points: 0 };
  const team = inPlay[0].team;
  const counting = [];
  for (const s of inPlay) {
    if (s.team !== team) break;
    counting.push(s);
  }
  return { team, stones: counting, points: counting.length };
}

export function scoreEnd(stones) {
  const c = countingStones(stones);
  return c.team === -1 ? [0, 0] : (c.team === 0 ? [c.points, 0] : [0, c.points]);
}

// The team that did not score takes the hammer; a blank end keeps it.
export function nextHammer(currentHammer, endScore) {
  if (endScore[0] === 0 && endScore[1] === 0) return currentHammer;
  return endScore[0] > 0 ? 1 : 0;
}

// A stone is out of play past the back line, off the side, or hogged:
// stopped short of the far hog line without touching another stone.
export function settleOutOfPlay(stones) {
  const removed = [];
  for (const s of stones) {
    if (s.removed || !s.thrown) continue;
    const pastBack = s.x - SHEET.stoneR > SHEET.backX;
    const offSide = Math.abs(s.y) > SHEET.width / 2 - 0.05;
    const hogged = !s.crossedHog && !s.touchedStone && s.x > SHEET.hogNearX;
    if (pastBack || offSide || hogged) {
      s.removed = true;
      s.vx = 0; s.vy = 0; s.moving = false;
      removed.push({ stone: s, reason: pastBack ? 'through the house' : offSide ? 'off the sheet' : 'hogged' });
    }
  }
  return removed;
}

// Free guard zone: before the fifth stone of the end, an opponent guard
// sitting between hog line and house cannot be removed from play. If a
// takeout knocks it out, the guard is restored and the thrown stone is
// removed instead — the real rule, simplified to its consequence.
export function isFreeGuard(s, stonesThrownThisEnd) {
  return stonesThrownThisEnd < 5 && !s.removed &&
    s.x > SHEET.hogFarX && s.x < SHEET.buttonX - SHEET.houseR &&
    Math.abs(s.y) < SHEET.houseR;
}

export function snapshotPositions(stones) {
  return stones.map(s => ({ id: s.id, x: s.x, y: s.y, removed: s.removed }));
}

export function enforceFreeGuard(before, stones, thrownStone, stonesThrownThisEnd) {
  if (stonesThrownThisEnd >= 5) return null;
  for (const snap of before) {
    if (snap.removed || snap.id === thrownStone.id) continue;
    const s = stones.find(t => t.id === snap.id);
    if (!s || s.team === thrownStone.team) continue;
    const wasGuard = snap.x > SHEET.hogFarX && snap.x < SHEET.buttonX - SHEET.houseR &&
      Math.abs(snap.y) < SHEET.houseR;
    if (wasGuard && s.removed) {
      s.x = snap.x; s.y = snap.y; s.removed = false; s.vx = 0; s.vy = 0;
      thrownStone.removed = true; thrownStone.vx = 0; thrownStone.vy = 0;
      return s;
    }
  }
  return null;
}
