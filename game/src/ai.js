// The opposing skip. Reads the house like a curler: take out the counting
// stone, draw to the button, guard a lead late, freeze behind cover.
// Returns a throw plan {angle, speed, curl, call} with difficulty error.

import { SHEET, PHYSICS, drawSpeedFor } from './config.js';
import { countingStones, distToButton, inHouse } from './scoring.js';
import { clamp } from './physics.js';

// Solve a throw that arrives at (tx, ty): aim wide of the target to let the
// curl bring it back, pick weight from the stopping distance.
export function solveThrow(tx, ty, curl, extraSpeed = 0) {
  const dx = tx - SHEET.hackX;
  const dist = Math.hypot(dx, ty);
  // Curl bends the stone roughly 1.5 units over a full draw at full handle
  // (measured against the integrator in the headless playtest).
  const bend = curl * 1.5 * Math.min(1, dist / 27);
  const aimY = ty - bend;
  const angle = Math.atan2(aimY, dx);
  const speed = drawSpeedFor(dist) + extraSpeed;
  return { angle, speed, curl };
}

function gauss(rng) {
  return (rng() + rng() + rng() - 1.5) / 1.5; // -1..1, centre-weighted
}

export function chooseAiShot(state, rng = Math.random) {
  const { stones, aiTeam, stonesLeft, endIndex, endsTotal, score } = state;
  const counting = countingStones(stones);
  const oppCounting = counting.team !== -1 && counting.team !== aiTeam;
  const myCounting = counting.team === aiTeam;
  const lastStone = stonesLeft[aiTeam] === 1;
  const lateEnd = endIndex >= endsTotal - 1;
  const scoreDiff = score[aiTeam] - score[1 - aiTeam];
  let plan;

  const bestOpp = stones.filter(s => s.team !== aiTeam && inHouse(s))
    .sort((a, b) => distToButton(a) - distToButton(b))[0];
  const guardInFront = stones.some(s => !s.removed && s.team === aiTeam &&
    s.x > SHEET.hogFarX && s.x < SHEET.buttonX - SHEET.houseR && Math.abs(s.y) < 1.2);

  if (oppCounting && bestOpp && (lastStone || counting.points >= 2 ||
      (distToButton(bestOpp) < 1.1 && rng() < 0.55))) {
    // Takeout: hit the counting stone with pace to remove it and roll.
    const curl = bestOpp.y > 0 ? -0.55 : 0.55;
    plan = { ...solveThrow(bestOpp.x, bestOpp.y, curl, 2.6), call: 'TAKEOUT' };
  } else if (myCounting && guardInFront === false && !lastStone && (lateEnd || scoreDiff > 0) && rng() < 0.7) {
    // Guard the house we own: park in front of the rings, centre line.
    const curl = rng() < 0.5 ? -0.7 : 0.7;
    plan = { ...solveThrow(SHEET.buttonX - SHEET.houseR - 1.5, 0, curl, 0), call: 'GUARD' };
  } else if (oppCounting && bestOpp && rng() < 0.5) {
    // Freeze: draw in tight behind / beside their counting stone.
    const curl = bestOpp.y > 0 ? 0.8 : -0.8;
    plan = { ...solveThrow(bestOpp.x - 0.95, bestOpp.y * 0.9, curl, 0.1), call: 'FREEZE' };
  } else {
    // Draw to the button, slight offset so stones do not stack dead centre.
    const curl = rng() < 0.5 ? -0.85 : 0.85;
    const tx = SHEET.buttonX + (rng() - 0.5) * 0.8;
    const ty = (rng() - 0.5) * 1.1;
    plan = { ...solveThrow(tx, ty, curl, 0.05), call: 'DRAW' };
  }

  const diff = state.difficulty;
  plan.angle += gauss(rng) * diff.aimError * 0.012;
  plan.speed = clamp(plan.speed + gauss(rng) * diff.weightError, 4.5, PHYSICS.maxSpeed);
  return plan;
}
