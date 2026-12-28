// Bend the Sheet match flow: turns, hammer, ends, input (aim / weight /
// curl / sweep-scrub), AI turns, banners, and deterministic ?shot= scenes
// used for the entry screenshots. Physics lives in physics.js.

import { SHEET, TEAMS, MATCH, drawSpeedFor } from './config.js';
import { makeStone, launchStone, stepStones, anyMoving, stoneSpeed, simulatePreview, clamp } from './physics.js';
import { countingStones, scoreEnd, nextHammer, settleOutOfPlay, snapshotPositions, enforceFreeGuard } from './scoring.js';
import { chooseAiShot, solveThrow } from './ai.js';
import { drawGame, screenToWorld, VIEW } from './render.js';
import { RinkAudio } from './audio.js';

const canvas = document.getElementById('rink');
const ctx = canvas.getContext('2d');
const audio = new RinkAudio();
const params = new URLSearchParams(location.search);
const shotMode = params.get('shot');

const state = {
  phase: 'menu', // menu | aim | sliding | banner | matchEnd
  stones: [], lanes: [],
  endIndex: 0, endsTotal: MATCH.defaultEnds,
  endScores: [], score: [0, 0],
  hammer: 1, turnTeam: 0,
  stonesLeft: [MATCH.stonesPerTeam, MATCH.stonesPerTeam],
  thrownThisEnd: 0,
  aimTarget: { x: SHEET.buttonX, y: 0 },
  aimAngle: 0, aimSpeed: 8, aimCurl: 0.7,
  charging: false, chargeDir: 1,
  sweepStone: null, sweepVigor: 0,
  countingIds: new Set(), countingText: 'House is empty.',
  message: 'Bend the Sheet', subMessage: '',
  banner: null, bannerTimer: 0, afterBanner: null,
  aiTimer: 0, aiPlan: null,
  difficulty: MATCH.difficulties[1],
  timeScale: 1, paused: false,
  lastThrowSnapshot: null, lastThrown: null,
};

const keys = new Set();
const pressedQueue = []; // input buffering: taps are never lost between frames
let mouse = { x: 640, y: 300, down: false, lastX: 640, scrub: 0 };

function say(message, sub = '') {
  state.message = message;
  state.subMessage = sub;
}

function refreshCounting() {
  const c = countingStones(state.stones);
  state.countingIds = new Set(c.stones.map(s => s.id));
  state.countingText = c.team === -1
    ? 'House is empty — first stone in counts.'
    : `${TEAMS[c.team].name} counting ${c.points} (gold ring).`;
  return c;
}

function startMatch() {
  state.endIndex = 0;
  state.endScores = [];
  state.score = [0, 0];
  state.hammer = 1; // Azure starts with hammer: the player must steal early.
  startEnd();
  say('End 1 — you are CRIMSON.', 'Azure holds the hammer. Draw to the button, then sweep to carve your lane.');
}

function startEnd() {
  state.stones = [];
  state.lanes = [];
  state.stonesLeft = [MATCH.stonesPerTeam, MATCH.stonesPerTeam];
  state.thrownThisEnd = 0;
  state.turnTeam = 1 - state.hammer;
  state.sweepStone = null;
  state.sweepVigor = 0;
  refreshCounting();
  beginTurn();
}

function beginTurn() {
  state.banner = null;
  if (state.turnTeam === 0) {
    state.phase = 'aim';
    state.aimTarget = { x: SHEET.buttonX, y: 0 };
    updateAimFromTarget();
    const hammerNote = state.stonesLeft[0] === 1 && state.hammer === 0 ? ' Last stone — hammer is yours.' : '';
    say(`Your stone, CRIMSON.${hammerNote}`, 'Aim with the mouse, set curl with A/D, hold Space for weight, release to throw.');
  } else {
    state.phase = 'aim';
    state.aiTimer = 1.0;
    state.aiPlan = chooseAiShot({
      stones: state.stones, aiTeam: 1, stonesLeft: state.stonesLeft,
      endIndex: state.endIndex, endsTotal: state.endsTotal,
      score: state.score, difficulty: state.difficulty,
    });
    say(`AZURE skip calls ${state.aiPlan.call}.`, 'Watch the line they carve — their melt lane stays on the ice too.');
  }
}

function updateAimFromTarget() {
  const dx = state.aimTarget.x - SHEET.hackX;
  const dy = state.aimTarget.y;
  // Aim wide so the curl bends the stone back onto the target.
  const bend = state.aimCurl * 1.5 * Math.min(1, Math.hypot(dx, dy) / 27);
  state.aimAngle = Math.atan2(dy - bend, dx);
  if (!state.charging) {
    state.aimSpeed = clamp(drawSpeedFor(Math.hypot(dx, dy)) + 0.05, 4.5, 12.4);
  }
  state.preview = simulatePreview(state.aimAngle, state.aimSpeed, state.aimCurl, state.lanes);
}

function throwStone(team, angle, speed, curl) {
  const stone = makeStone(team, SHEET.hackX, 0);
  state.stones.push(stone);
  state.lastThrowSnapshot = snapshotPositions(state.stones);
  state.lastThrown = stone;
  launchStone(stone, angle, speed, curl);
  state.stonesLeft[team]--;
  state.thrownThisEnd++;
  state.sweepStone = stone;
  state.sweepVigor = 0;
  state.phase = 'sliding';
  state.preview = null;
  audio.tick();
}

function carveLane(stone, vigor) {
  const speed = stoneSpeed(stone);
  if (speed < 0.4 || vigor < 0.22) return;
  const ux = stone.vx / speed, uy = stone.vy / speed;
  const bx = stone.x + ux * 0.85, by = stone.y + uy * 0.85;
  const last = state.lanes[state.lanes.length - 1];
  if (last && Math.hypot(bx - last.x, by - last.y) < 0.16) return;
  state.lanes.push({ x: bx, y: by, dx: ux, dy: uy, strength: vigor });
  if (state.lanes.length > 1100) state.lanes.splice(0, state.lanes.length - 1100);
}

function settleTurn() {
  const removed = settleOutOfPlay(state.stones);
  const restored = enforceFreeGuard(
    state.lastThrowSnapshot, state.stones, state.lastThrown, state.thrownThisEnd);
  state.sweepStone = null;
  state.sweepVigor = 0;
  audio.setSlide(0); audio.setSweep(0);
  const c = refreshCounting();
  if (restored) {
    say('Free guard zone!', 'That guard was protected — it is restored and the thrown stone is removed.');
  } else if (removed.length && removed[0].stone === state.lastThrown) {
    say(`Stone ${removed[0].reason}.`, c.team === -1 ? 'House still empty.' : `${TEAMS[c.team].name} counting ${c.points}.`);
  } else if (c.team !== -1) {
    say(`${TEAMS[c.team].name} counting ${c.points}.`,
      state.lanes.length > 40 ? 'The carved lanes are live — later stones will follow them.' : 'Sweep harder to carve a lane the next stone can ride.');
    if (c.points >= 2) audio.cheer(false);
  } else {
    say('House still empty.', 'Draw weight reaches the button; sweep to stretch it.');
  }

  if (state.stonesLeft[0] === 0 && state.stonesLeft[1] === 0) {
    finishEnd();
  } else {
    state.turnTeam = 1 - state.turnTeam;
    state.phase = 'banner';
    state.bannerTimer = 0.85;
    state.afterBanner = beginTurn;
  }
}

function finishEnd() {
  const endScore = scoreEnd(state.stones);
  state.endScores[state.endIndex] = endScore;
  state.score[0] += endScore[0];
  state.score[1] += endScore[1];
  const scorer = endScore[0] > 0 ? 0 : endScore[1] > 0 ? 1 : -1;
  state.hammer = nextHammer(state.hammer, endScore);
  const title = scorer === -1
    ? `END ${state.endIndex + 1} — BLANK`
    : `END ${state.endIndex + 1} — ${TEAMS[scorer].name} +${Math.max(endScore[0], endScore[1])}`;
  const sub = `Score CRM ${state.score[0]} — ${state.score[1]} AZR · Hammer: ${TEAMS[state.hammer].name}`;
  if (scorer === 0) audio.cheer(true);
  state.banner = { title, sub };
  state.phase = 'banner';
  state.bannerTimer = 2.8;
  state.afterBanner = () => {
    state.endIndex++;
    if (state.endIndex >= state.endsTotal) finishMatch();
    else { startEnd(); say(`End ${state.endIndex + 1}.`, `${TEAMS[state.hammer].name} holds the hammer.`); }
  };
}

function finishMatch() {
  state.phase = 'matchEnd';
  const winner = state.score[0] > state.score[1] ? 0 : state.score[1] > state.score[0] ? 1 : -1;
  state.banner = {
    title: winner === -1 ? 'MATCH DRAWN' : winner === 0 ? 'CRIMSON WINS THE SHEET' : 'AZURE WINS THE SHEET',
    sub: `Final CRM ${state.score[0]} — ${state.score[1]} AZR · Press R or click to play again`,
  };
  if (winner === 0) audio.cheer(true);
}

function playerThrow() {
  throwStone(0, state.aimAngle, state.aimSpeed, state.aimCurl);
  say('Stone away — SWEEP!', 'Scrub the mouse side to side (or hold Space). Hard sweeping carves a melt lane.');
}

function update(dt) {
  while (pressedQueue.length) handlePress(pressedQueue.shift());
  if (state.paused) return;

  if (state.phase === 'aim' && state.turnTeam === 0) {
    if (keys.has('a') || keys.has('arrowleft')) state.aimCurl = clamp(state.aimCurl - dt * 1.6, -1, 1);
    if (keys.has('d') || keys.has('arrowright')) state.aimCurl = clamp(state.aimCurl + dt * 1.6, -1, 1);
    if (state.charging) {
      state.aimSpeed += state.chargeDir * dt * 5.2;
      if (state.aimSpeed > 12.4) { state.aimSpeed = 12.4; state.chargeDir = -1; }
      if (state.aimSpeed < 4.5) { state.aimSpeed = 4.5; state.chargeDir = 1; }
    }
    updateAimFromTarget();
  }

  if (state.phase === 'aim' && state.turnTeam === 1) {
    state.aiTimer -= dt;
    if (state.aiTimer <= 0 && state.aiPlan) {
      const p = state.aiPlan;
      state.aiPlan = null;
      throwStone(1, p.angle, p.speed, p.curl);
    }
  }

  if (state.phase === 'sliding') {
    const stone = state.sweepStone;
    // Sweep vigor: mouse scrubbing, Space held, or the AI sweeping its own.
    let target = 0;
    if (stone && stone.team === 0) {
      target = clamp(mouse.scrub * 2.4, 0, 1);
      if (keys.has(' ') || mouse.down) target = Math.max(target, 0.78);
    } else if (stone && stone.team === 1) {
      // Sweep only when the projected stopping point falls short of the house.
      const projectedStop = stone.x + (stoneSpeed(stone) ** 2) / (2 * 1.15);
      target = projectedStop < SHEET.buttonX + 0.7 && stone.x < SHEET.buttonX - 1 ? 0.85 : 0.05;
    }
    state.sweepVigor += (target - state.sweepVigor) * Math.min(1, dt * 9);
    mouse.scrub *= Math.pow(0.02, dt);

    const sub = Math.max(1, Math.round(dt / (1 / 240)));
    const h = dt / sub;
    for (let i = 0; i < sub; i++) {
      stepStones(state.stones, h, state.lanes,
        stone ? { stoneId: stone.id, vigor: state.sweepVigor } : null,
        (rel) => { audio.clack(rel); if (rel > 2.2) audio.cheer(false); });
      if (stone) carveLane(stone, state.sweepVigor);
    }
    if (stone) {
      audio.setSlide(clamp(stoneSpeed(stone) / 10, 0, 1));
      audio.setSweep(state.sweepVigor * clamp(stoneSpeed(stone) / 6, 0, 1));
    }
    refreshCounting();
    if (!anyMoving(state.stones)) settleTurn();
  }

  if (state.phase === 'banner') {
    state.bannerTimer -= dt;
    if (state.bannerTimer <= 0) {
      const next = state.afterBanner;
      state.afterBanner = null;
      if (next) next();
    }
  }
}

function handlePress(key) {
  audio.ensure();
  if (key === 'm') { say(audio.toggleMute() ? 'Sound off.' : 'Sound on.'); return; }
  if (key === 'r') { startMatch(); return; }
  if (key === 'f') { state.timeScale = state.timeScale === 1 ? 2 : 1; say(`Speed ${state.timeScale}x.`); return; }
  if (key === 'p') { state.paused = !state.paused; return; }
  if (state.phase === 'menu') {
    if (key === '1') state.difficulty = MATCH.difficulties[0];
    else if (key === '2') state.difficulty = MATCH.difficulties[1];
    else if (key === '3') state.difficulty = MATCH.difficulties[2];
    else if (key === 'e') {
      const i = MATCH.endsOptions.indexOf(state.endsTotal);
      state.endsTotal = MATCH.endsOptions[(i + 1) % MATCH.endsOptions.length];
    } else { startMatch(); return; }
    showMenu();
    return;
  }
  if (state.phase === 'matchEnd') { startMatch(); return; }
  if (state.phase === 'aim' && state.turnTeam === 0) {
    if (key === '1') { state.aimTarget = { x: SHEET.buttonX - SHEET.houseR - 1.5, y: 0 }; }
    if (key === '2') { state.aimTarget = { x: SHEET.buttonX, y: 0 }; }
    if (key === '3') {
      const opp = state.stones.filter(s => !s.removed && s.team === 1)
        .sort((a, b) => Math.hypot(a.x - SHEET.buttonX, a.y) - Math.hypot(b.x - SHEET.buttonX, b.y))[0];
      state.aimTarget = opp ? { x: opp.x, y: opp.y } : { x: SHEET.buttonX, y: 0 };
      state.charging = false;
      updateAimFromTarget();
      state.aimSpeed = clamp(state.aimSpeed + 2.6, 4.5, 12.4);
      state.preview = simulatePreview(state.aimAngle, state.aimSpeed, state.aimCurl, state.lanes);
      say('Takeout weight set.', 'Hold Space to fine-tune, release to throw.');
      return;
    }
    updateAimFromTarget();
  }
}

function showMenu() {
  state.phase = 'menu';
  state.banner = {
    title: 'BEND THE SHEET',
    sub: `You are CRIMSON · ${state.endsTotal} ends · AI ${state.difficulty.name} · 1/2/3 difficulty · E ends · Click to play`,
  };
  say('Sweeping carves melt lanes into the ice.', 'Later stones ride your lanes — or your opponent’s. Hammer throws last each end.');
  // A dressed sheet behind the menu: stones in the house, a carved lane.
  state.stones = [];
  state.lanes = [];
  const demo = [[0, 29.1, 0.4], [1, 30.1, -0.7], [0, 28.2, -1.2], [1, 26.4, 0.9], [0, 25.6, -0.3]];
  for (const [team, x, y] of demo) {
    const s = makeStone(team, x, y); s.thrown = true; s.crossedHog = true;
    state.stones.push(s);
  }
  for (let x = 12; x < 28.6; x += 0.35) {
    state.lanes.push({ x, y: Math.sin(x * 0.32) * 0.55, dx: 1, dy: Math.cos(x * 0.32) * 0.17, strength: 0.85 });
  }
  state.endScores = []; state.score = [0, 0]; state.endIndex = 0; state.hammer = 1;
  state.stonesLeft = [6, 6];
  refreshCounting();
}

// Deterministic scenes for screenshots: real game state, real renderer.
function setupShot(kind) {
  showMenu();
  state.banner = null;
  state.endScores = [[2, 0], [0, 3]];
  state.score = [2, 3];
  state.endIndex = 2;
  state.hammer = 0;
  state.stonesLeft = [2, 3];
  state.stones = [];
  const put = (team, x, y) => {
    const s = makeStone(team, x, y); s.thrown = true; s.crossedHog = true;
    state.stones.push(s); return s;
  };
  put(1, 29.9, -0.55);       // azure counting
  put(0, 28.75, 0.95);       // crimson in the rings
  put(1, 30.7, 0.8);
  put(0, 27.9, -1.35);
  put(1, 26.4, -1.05);       // azure guard
  put(0, 25.6, 1.15);        // crimson guard
  state.lanes = [];
  for (let x = 10; x < 23.4; x += 0.32) {
    const y = -1.5 + (x - 10) * 0.085 + Math.sin(x * 0.5) * 0.18;
    state.lanes.push({ x, y, dx: 1, dy: 0.1, strength: 0.95 });
  }
  if (kind === 'cover') {
    const hero = put(0, 24.1, -0.35);
    hero.vx = 5.4; hero.vy = 0.35; hero.spin = 0.7; hero.moving = true;
    state.sweepStone = hero;
    state.sweepVigor = 0.92;
    state.phase = 'sliding';
    state.aimSpeed = 8.1; state.aimCurl = 0.7;
    say('SWEEP! Carve the lane home.', 'The gold melt lane bends later stones toward the button.');
  } else if (kind === 'aim') {
    state.phase = 'aim';
    state.turnTeam = 0;
    state.aimTarget = { x: SHEET.buttonX, y: 0.1 };
    state.aimCurl = 0.8;
    updateAimFromTarget();
    say('Draw to the button.', 'Aim wide, let the curl bend it back. Hold Space for weight.');
  } else {
    state.endScores = [[2, 0], [0, 3], [2, 0]];
    state.score = [4, 3];
    // Crimson owns the two closest stones for the +2 the banner announces.
    state.stones[0].x = 30.9; state.stones[0].y = -1.15;
    state.stones[1].x = 29.15; state.stones[1].y = 0.42;
    state.stones[3].x = 29.85; state.stones[3].y = 0.95;
    state.banner = { title: 'END 3 — CRIMSON +2', sub: 'Score CRM 4 — 3 AZR · Hammer: AZURE' };
    state.phase = 'banner';
    state.aimSpeed = 8.4; state.aimCurl = -0.6; state.sweepVigor = 0;
    say('Two counting, gold rings in the house.', 'Azure takes the hammer into End 4.');
  }
  refreshCounting();
}

function canvasPos(evt) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (evt.clientX - rect.left) / rect.width * VIEW.w,
    y: (evt.clientY - rect.top) / rect.height * VIEW.h,
  };
}

canvas.addEventListener('pointermove', (evt) => {
  const p = canvasPos(evt);
  mouse.scrub = Math.min(1, mouse.scrub + Math.abs(p.x - mouse.lastX) / 260);
  mouse.lastX = p.x;
  mouse.x = p.x; mouse.y = p.y;
  if (state.phase === 'aim' && state.turnTeam === 0 && !state.charging) {
    const w = screenToWorld(p.x, p.y);
    if (w.x > SHEET.hackX + 2 && w.x < SHEET.length && Math.abs(w.y) < SHEET.width / 2) {
      state.aimTarget = w;
    }
  }
});
canvas.addEventListener('pointerdown', (evt) => {
  audio.ensure();
  mouse.down = true;
  if (state.phase === 'menu' || state.phase === 'matchEnd') { startMatch(); return; }
  if (state.phase === 'aim' && state.turnTeam === 0) {
    state.charging = true;
    state.chargeDir = 1;
    state.aimSpeed = 4.5;
  }
});
window.addEventListener('pointerup', () => {
  if (mouse.down && state.charging && state.phase === 'aim' && state.turnTeam === 0) {
    state.charging = false;
    playerThrow();
  }
  mouse.down = false;
});
window.addEventListener('keydown', (evt) => {
  const key = evt.key.toLowerCase();
  if (key === ' ') evt.preventDefault();
  if (!keys.has(key)) pressedQueue.push(key);
  keys.add(key);
  if (key === ' ' && state.phase === 'aim' && state.turnTeam === 0 && !state.charging) {
    audio.ensure();
    state.charging = true;
    state.chargeDir = 1;
    state.aimSpeed = 4.5;
  }
});
window.addEventListener('keyup', (evt) => {
  const key = evt.key.toLowerCase();
  keys.delete(key);
  if (key === ' ' && state.charging && state.phase === 'aim' && state.turnTeam === 0) {
    state.charging = false;
    playerThrow();
  }
});

let lastTime = performance.now();
function frame(now) {
  const rawDt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  if (!shotMode) update(rawDt * state.timeScale);
  drawGame(ctx, state, shotMode ? 4.2 : now / 1000);
  requestAnimationFrame(frame);
}

if (shotMode) setupShot(shotMode);
else showMenu();
requestAnimationFrame(frame);

// Playtest / debug surface.
window.__curling = { state, startMatch, throwStone, solveThrow };
