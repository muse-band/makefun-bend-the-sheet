// Stone physics: sliding friction, handle curl, melt-lane effects carved by
// sweeping, and equal-mass stone collisions. Pure functions, no DOM, so the
// headless playtest can run whole matches in Node.

import { SHEET, PHYSICS } from './config.js';

let nextStoneId = 1;

export function makeStone(team, x, y) {
  return {
    id: nextStoneId++, team, x, y, vx: 0, vy: 0,
    spin: 0, angle: Math.random() * Math.PI * 2,
    moving: false, removed: false, thrown: false,
    touchedStone: false, crossedHog: false,
  };
}

export function stoneSpeed(s) { return Math.hypot(s.vx, s.vy); }

export function launchStone(s, angle, speed, curl) {
  s.vx = Math.cos(angle) * speed;
  s.vy = Math.sin(angle) * speed;
  s.spin = curl; // -1..1, sign is the handle direction
  s.moving = true;
  s.thrown = true;
  s.touchedStone = false;
  s.crossedHog = false;
}

// A melt lane is a ribbon of points the brush carved while sweeping.
// Stones inside a lane slide further and get tugged along its direction:
// sweeping literally bends the sheet for every later stone this end.
export function laneEffectAt(lanes, x, y) {
  let strength = 0, pullX = 0, pullY = 0;
  for (const p of lanes) {
    const dx = x - p.x, dy = y - p.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > PHYSICS.laneWidth * PHYSICS.laneWidth) continue;
    const fall = 1 - Math.sqrt(d2) / PHYSICS.laneWidth;
    const w = p.strength * fall;
    if (w > strength) strength = w;
    pullX += p.dx * w;
    pullY += p.dy * w;
  }
  return { strength: Math.min(1, strength), pullX, pullY };
}

function stepOneStone(s, dt, lanes, sweep) {
  const speed = stoneSpeed(s);
  if (speed <= 0) { s.moving = false; return; }
  const ux = s.vx / speed, uy = s.vy / speed;

  let friction = PHYSICS.friction;
  let curlScale = 1;
  const lane = laneEffectAt(lanes, s.x, s.y);
  if (lane.strength > 0) friction *= 1 - PHYSICS.laneFrictionCut * lane.strength;
  if (sweep && sweep.stoneId === s.id && sweep.vigor > 0) {
    friction *= 1 - PHYSICS.sweepFrictionCut * sweep.vigor;
    curlScale = 1 - PHYSICS.sweepCurlCut * sweep.vigor;
  }

  // Curl: lateral acceleration from the handle, strongest mid-slide.
  const curlA = s.spin * PHYSICS.curlAccel * Math.min(1, speed / 4) * curlScale;
  let ax = -uy * curlA, ay = ux * curlA;

  // Melt-lane tug along the carved direction.
  if (lane.strength > 0) {
    ax += lane.pullX * PHYSICS.lanePull;
    ay += lane.pullY * PHYSICS.lanePull;
  }

  s.vx += ax * dt;
  s.vy += ay * dt;

  const newSpeed = stoneSpeed(s);
  const slowed = Math.max(0, newSpeed - friction * dt);
  if (slowed <= PHYSICS.stopSpeed && newSpeed < 0.35) {
    s.vx = 0; s.vy = 0; s.moving = false;
  } else if (newSpeed > 0) {
    const k = Math.min(slowed, PHYSICS.maxSpeed) / newSpeed;
    s.vx *= k; s.vy *= k;
  }
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.angle += s.spin * dt * 1.4;
  if (s.x - SHEET.stoneR > SHEET.hogFarX) s.crossedHog = true;
}

export function collideStones(stones, onClack) {
  const r2 = SHEET.stoneR * 2;
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (a.removed) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (b.removed) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= r2 * r2 || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const nx = dx / d, ny = dy / d;
      // Positional separation so stones never overlap at rest.
      const push = (r2 - d) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      // Equal-mass elastic exchange along the normal.
      const van = a.vx * nx + a.vy * ny;
      const vbn = b.vx * nx + b.vy * ny;
      const rel = van - vbn;
      if (rel > 0) {
        const impulse = rel * (1 + PHYSICS.restitution) / 2;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        b.vx += impulse * nx; b.vy += impulse * ny;
        // A whisper of spin transfer: hit stones pick up rotation.
        b.spin = clamp(b.spin + (a.spin - b.spin) * 0.25, -1, 1);
        a.touchedStone = true;
        b.touchedStone = true;
        a.moving = stoneSpeed(a) > PHYSICS.stopSpeed;
        b.moving = stoneSpeed(b) > PHYSICS.stopSpeed;
        if (onClack) onClack(rel, (a.x + b.x) / 2, (a.y + b.y) / 2);
      }
    }
  }
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

// Advance every stone. sweep = {stoneId, vigor} or null.
export function stepStones(stones, dt, lanes, sweep, onClack) {
  for (const s of stones) {
    if (s.removed) continue;
    if (stoneSpeed(s) > 0) stepOneStone(s, dt, lanes, sweep);
    else s.moving = false;
  }
  collideStones(stones, onClack);
  for (const s of stones) {
    if (!s.removed && stoneSpeed(s) <= PHYSICS.stopSpeed) {
      if (stoneSpeed(s) > 0 && !s.moving) { s.vx = 0; s.vy = 0; }
      s.moving = stoneSpeed(s) > PHYSICS.stopSpeed;
    }
  }
}

export function anyMoving(stones) {
  return stones.some(s => !s.removed && stoneSpeed(s) > PHYSICS.stopSpeed);
}

// Ghost trajectory for the aim preview: same integrator, no collisions.
export function simulatePreview(angle, speed, curl, lanes) {
  const ghost = makeStone(0, SHEET.hackX, 0);
  launchStone(ghost, angle, speed, curl);
  const points = [{ x: ghost.x, y: ghost.y }];
  const dt = 1 / 60;
  for (let i = 0; i < 60 * 14 && stoneSpeed(ghost) > PHYSICS.stopSpeed; i++) {
    stepOneStone(ghost, dt, lanes, null);
    if (i % 6 === 0) points.push({ x: ghost.x, y: ghost.y });
    if (ghost.x > SHEET.length || Math.abs(ghost.y) > SHEET.width / 2) break;
  }
  points.push({ x: ghost.x, y: ghost.y });
  return points;
}
