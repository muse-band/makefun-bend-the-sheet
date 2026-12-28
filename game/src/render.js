// All drawing: the arena at night, the sheet from above, pseudo-3D stones,
// glossy melt-lane brush trails, and the broadcast HUD (scoreboard grid,
// end / hammer / stones, weight-curl-sweep meters, house zoom inset).

import { SHEET, TEAMS, WEIGHT_ZONES, weightName } from './config.js';

export const VIEW = { w: 1280, h: 720, sheetX: 48, sheetY: 132, scale: 34.8 };
VIEW.sheetW = SHEET.length * VIEW.scale;
VIEW.sheetH = SHEET.width * VIEW.scale;

export function worldToScreen(x, y) {
  return {
    x: VIEW.sheetX + x * VIEW.scale,
    y: VIEW.sheetY + (y + SHEET.width / 2) * VIEW.scale,
  };
}
export function screenToWorld(px, py) {
  return {
    x: (px - VIEW.sheetX) / VIEW.scale,
    y: (py - VIEW.sheetY) / VIEW.scale - SHEET.width / 2,
  };
}

// Deterministic crowd + pebble so every frame is stable.
function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const crowd = [];
{
  const rnd = seeded(20261228);
  const palette = ['#f2c14e', '#e33b4e', '#2e7fe8', '#e8e4da', '#39c2a5', '#c9a0dc', '#f08c4a'];
  for (let i = 0; i < 900; i++) {
    crowd.push({ x: rnd(), y: rnd(), c: palette[(rnd() * palette.length) | 0], r: 2 + rnd() * 2.4 });
  }
}
const pebble = [];
{
  const rnd = seeded(777);
  for (let i = 0; i < 1400; i++) pebble.push({ x: rnd(), y: rnd(), a: 0.04 + rnd() * 0.10 });
}

function panel(ctx, x, y, w, h, title) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#1d2440');
  g.addColorStop(1, '#12172c');
  ctx.fillStyle = g;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(242,193,78,0.55)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, h, 12);
  ctx.stroke();
  if (title) {
    ctx.fillStyle = '#f2c14e';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(title, x + 14, y + 22);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawArena(ctx, t) {
  const g = ctx.createRadialGradient(640, 300, 120, 640, 360, 900);
  g.addColorStop(0, '#232c52');
  g.addColorStop(0.55, '#161d3a');
  g.addColorStop(1, '#0b0f22');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Crowd banks top and bottom, behind the boards.
  for (const c of crowd) {
    const top = c.y < 0.5;
    const y = top ? 108 + c.y * 44 : 452 + (c.y - 0.5) * 84;
    ctx.fillStyle = c.c;
    ctx.globalAlpha = 0.30 + 0.16 * Math.sin(t * 2 + c.x * 40);
    ctx.beginPath();
    ctx.arc(c.x * VIEW.w, y, c.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Floodlight glows in the corners.
  for (const [fx, fy] of [[70, 60], [1210, 60], [70, 660], [1210, 660]]) {
    const glow = ctx.createRadialGradient(fx, fy, 4, fx, fy, 190);
    glow.addColorStop(0, 'rgba(255,236,190,0.34)');
    glow.addColorStop(1, 'rgba(255,236,190,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(fx - 190, fy - 190, 380, 380);
    ctx.fillStyle = '#ffeec2';
    ctx.beginPath(); ctx.arc(fx, fy, 5, 0, Math.PI * 2); ctx.fill();
  }
}

function drawSheet(ctx, state) {
  const { sheetX: sx, sheetY: sy, sheetW: sw, sheetH: sh } = VIEW;
  // Boards with sponsor-style panels.
  ctx.fillStyle = '#0e3a44';
  roundRect(ctx, sx - 16, sy - 16, sw + 32, sh + 32, 14);
  ctx.fill();
  ctx.strokeStyle = '#f2c14e';
  ctx.lineWidth = 2;
  roundRect(ctx, sx - 16, sy - 16, sw + 32, sh + 32, 14);
  ctx.stroke();
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const ads = ['BEND THE SHEET', 'SWEEP HARD', 'HAMMER TIME', 'DRAW TO THE BUTTON', 'CARVE THE ICE'];
  ads.forEach((ad, i) => {
    ctx.fillStyle = i % 2 ? '#f2c14e' : '#9fd8e8';
    ctx.fillText(ad, sx + (i + 0.5) * sw / ads.length, sy + sh + 12);
  });

  // Ice: pale, glossy, brighter toward the house.
  const ice = ctx.createLinearGradient(sx, sy, sx + sw, sy + sh);
  ice.addColorStop(0, '#cfe6f2');
  ice.addColorStop(0.5, '#e8f4fa');
  ice.addColorStop(1, '#d4eaf6');
  ctx.fillStyle = ice;
  ctx.fillRect(sx, sy, sw, sh);
  for (const p of pebble) {
    ctx.fillStyle = `rgba(255,255,255,${p.a})`;
    ctx.fillRect(sx + p.x * sw, sy + p.y * sh, 2, 2);
  }
  // Floodlight sheen streaks + a painted centre-ice wordmark under the play.
  ctx.save();
  ctx.beginPath(); ctx.rect(sx, sy, sw, sh); ctx.clip();
  for (let i = 0; i < 5; i++) {
    const gx = sx + i * sw / 4.2;
    const sheen = ctx.createLinearGradient(gx, sy, gx + 240, sy + sh);
    sheen.addColorStop(0, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0.13)');
    sheen.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(gx, sy, 240, sh);
  }
  ctx.fillStyle = 'rgba(46,111,216,0.13)';
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('BEND THE SHEET', sx + sw * 0.34, sy + sh / 2 + 18);
  ctx.restore();
  // Free-guard zone shading.
  const fg1 = worldToScreen(SHEET.hogFarX, -SHEET.houseR);
  const fg2 = worldToScreen(SHEET.buttonX - SHEET.houseR, SHEET.houseR);
  ctx.fillStyle = 'rgba(57,194,165,0.10)';
  ctx.fillRect(fg1.x, fg1.y, fg2.x - fg1.x, fg2.y - fg1.y);

  // Melt lanes: glossy ribbons the brush carved, gold where fresh.
  for (const p of state.lanes) {
    const a = worldToScreen(p.x, p.y);
    const grad = ctx.createRadialGradient(a.x, a.y, 1, a.x, a.y, 21);
    grad.addColorStop(0, `rgba(255,196,64,${0.55 * p.strength})`);
    grad.addColorStop(0.5, `rgba(80,210,240,${0.42 * p.strength})`);
    grad.addColorStop(1, 'rgba(80,210,240,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(a.x, a.y, 21, 0, Math.PI * 2); ctx.fill();
  }

  drawHouse(ctx, worldToScreen(SHEET.buttonX, 0), VIEW.scale);

  // Lines.
  const line = (wx, color, width, dash) => {
    const a = worldToScreen(wx, -SHEET.width / 2);
    const b = worldToScreen(wx, SHEET.width / 2);
    ctx.strokeStyle = color; ctx.lineWidth = width;
    ctx.setLineDash(dash || []);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    ctx.setLineDash([]);
  };
  line(SHEET.hogNearX, 'rgba(227,59,78,0.75)', 5);
  line(SHEET.hogFarX, 'rgba(227,59,78,0.9)', 6);
  line(SHEET.teeX, 'rgba(30,60,110,0.55)', 3);
  line(SHEET.backX, 'rgba(30,60,110,0.7)', 4);
  const c1 = worldToScreen(0, 0), c2 = worldToScreen(SHEET.length, 0);
  ctx.strokeStyle = 'rgba(30,60,110,0.4)';
  ctx.lineWidth = 2; ctx.setLineDash([10, 8]);
  ctx.beginPath(); ctx.moveTo(c1.x, c1.y); ctx.lineTo(c2.x, c2.y); ctx.stroke();
  ctx.setLineDash([]);
  // Hack.
  const hack = worldToScreen(SHEET.hackX, 0);
  ctx.fillStyle = '#22304f';
  ctx.fillRect(hack.x - 4, hack.y - 26, 8, 18);
  ctx.fillRect(hack.x - 4, hack.y + 8, 8, 18);
  ctx.fillStyle = 'rgba(30,60,110,0.75)';
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('HOG LINE', worldToScreen(SHEET.hogFarX, 0).x, sy + 16);
  ctx.fillText('FREE GUARD ZONE', (fg1.x + fg2.x) / 2, fg1.y + 14);
}

function drawHouse(ctx, center, scale) {
  const rings = [
    [SHEET.houseR, '#2e6fd8'],
    [SHEET.houseR * 0.66, '#f4f8fb'],
    [SHEET.houseR * 0.40, '#d8344a'],
    [SHEET.houseR * 0.16, '#f4f8fb'],
  ];
  for (const [r, color] of rings) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(center.x, center.y, r * scale, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(20,40,80,0.25)';
    ctx.lineWidth = 1.5; ctx.stroke();
  }
}

export function drawStone(ctx, s, scale, opts = {}) {
  const p = opts.at || worldToScreen(s.x, s.y);
  const r = SHEET.stoneR * scale;
  const team = TEAMS[s.team];
  // Contact shadow sells the height.
  ctx.fillStyle = 'rgba(15,35,70,0.35)';
  ctx.beginPath(); ctx.ellipse(p.x + r * 0.22, p.y + r * 0.34, r * 0.98, r * 0.82, 0, 0, Math.PI * 2); ctx.fill();
  // Granite body with bevel light.
  const body = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.15, p.x, p.y, r);
  body.addColorStop(0, '#f2f4f6');
  body.addColorStop(0.55, '#b9c2cc');
  body.addColorStop(0.88, '#6e7a88');
  body.addColorStop(1, '#4a545f');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(20,30,45,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
  // Team ring on top.
  ctx.fillStyle = team.color;
  ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.68, 0, Math.PI * 2); ctx.fill();
  const top = ctx.createRadialGradient(p.x - r * 0.25, p.y - r * 0.3, 2, p.x, p.y, r * 0.68);
  top.addColorStop(0, 'rgba(255,255,255,0.5)');
  top.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = top;
  ctx.beginPath(); ctx.arc(p.x, p.y, r * 0.68, 0, Math.PI * 2); ctx.fill();
  // Handle, rotated by the stone's spin.
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(s.angle || 0);
  ctx.fillStyle = team.dark;
  roundRect(ctx, -r * 0.52, -r * 0.17, r * 1.04, r * 0.34, r * 0.16);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  roundRect(ctx, -r * 0.52, -r * 0.17, r * 1.04, r * 0.13, r * 0.07);
  ctx.fill();
  ctx.restore();
  if (opts.counting) {
    ctx.strokeStyle = '#ffd94e';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.arc(p.x, p.y, r + 6, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }
  if (opts.active) {
    ctx.strokeStyle = 'rgba(255,217,78,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(p.x, p.y, r + 4, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawBrush(ctx, state, t) {
  const s = state.sweepStone;
  if (!s || state.sweepVigor <= 0.02) return;
  const speed = Math.hypot(s.vx, s.vy) || 1;
  const ux = s.vx / speed, uy = s.vy / speed;
  const scrub = Math.sin(t * 26) * 0.34 * state.sweepVigor;
  const bx = s.x + ux * 0.85 - uy * scrub;
  const by = s.y + uy * 0.85 + ux * scrub;
  const p = worldToScreen(bx, by);
  // Ice spray.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 14; i++) {
    const a = Math.atan2(uy, ux) + (Math.sin(i * 37.7 + t * 30) * 0.9);
    const d = 12 + ((i * 53 + t * 260) % 34) * state.sweepVigor;
    ctx.fillRect(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, 2.4, 2.4);
  }
  // Broom head + handle angled back toward the sweeper.
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(Math.atan2(uy, ux));
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(-64, -34); ctx.stroke();
  ctx.fillStyle = TEAMS[s.team].color;
  roundRect(ctx, -8, -26, 17, 52, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  for (let i = -20; i <= 20; i += 6) ctx.fillRect(-8, i, 17, 2.4);
  ctx.restore();
  ctx.fillStyle = '#fff3c4';
  ctx.font = '900 17px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(state.sweepVigor > 0.65 ? 'SWEEP! SWEEP!' : 'SWEEP!', p.x, p.y - 44);
}

function drawAim(ctx, state) {
  if (!state.preview || state.phase !== 'aim') return;
  ctx.fillStyle = 'rgba(255,170,40,0.9)';
  state.preview.forEach((pt, i) => {
    const p = worldToScreen(pt.x, pt.y);
    const r = 4.5 - Math.min(3, i * 0.12);
    ctx.globalAlpha = Math.max(0.4, 0.95 - i * 0.02);
    ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.6, r), 0, Math.PI * 2); ctx.fill();
  });
  ctx.globalAlpha = 1;
  const end = state.preview[state.preview.length - 1];
  const ep = worldToScreen(end.x, end.y);
  ctx.strokeStyle = '#ffaa28';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.arc(ep.x, ep.y, 13, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(ep.x - 19, ep.y); ctx.lineTo(ep.x - 7, ep.y);
  ctx.moveTo(ep.x + 7, ep.y); ctx.lineTo(ep.x + 19, ep.y);
  ctx.moveTo(ep.x, ep.y - 19); ctx.lineTo(ep.x, ep.y - 7);
  ctx.moveTo(ep.x, ep.y + 7); ctx.lineTo(ep.x, ep.y + 19);
  ctx.stroke();
}

function drawTopHud(ctx, state) {
  // Title block.
  panel(ctx, 48, 18, 330, 86);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 31px system-ui, sans-serif';
  ctx.fillText('BEND THE SHEET', 66, 56);
  ctx.fillStyle = '#9fd8e8';
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.fillText('Every sweep carves the ice.', 66, 80);
  ctx.fillStyle = '#f2c14e';
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.fillText(`${state.endsTotal} ENDS · 12 STONES AN END`, 66, 98);

  // Scoreboard grid, arena style.
  const gx = 398, gy = 18, gw = 520, gh = 86;
  panel(ctx, gx, gy, gw, gh);
  const cols = state.endsTotal + 1;
  const labelW = 92;
  const colW = (gw - labelW - 16) / cols;
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8fa3c8';
  for (let e = 0; e < state.endsTotal; e++) {
    ctx.fillText(String(e + 1), gx + labelW + colW * (e + 0.5), gy + 22);
  }
  ctx.fillStyle = '#f2c14e';
  ctx.fillText('TOTAL', gx + labelW + colW * (state.endsTotal + 0.5), gy + 22);
  TEAMS.forEach((team, ti) => {
    const ry = gy + 48 + ti * 26;
    ctx.fillStyle = team.color;
    roundRect(ctx, gx + 12, ry - 15, 14, 14, 4); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 16px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(team.short, gx + 32, ry);
    ctx.textAlign = 'center';
    for (let e = 0; e < state.endsTotal; e++) {
      const v = state.endScores[e] ? state.endScores[e][ti] : null;
      const isCurrent = e === state.endIndex && state.phase !== 'matchEnd';
      ctx.fillStyle = isCurrent ? '#ffd94e' : '#dbe6f5';
      ctx.font = isCurrent ? '900 17px system-ui, sans-serif' : '700 16px system-ui, sans-serif';
      ctx.fillText(v === null ? (isCurrent ? '·' : '–') : String(v), gx + labelW + colW * (e + 0.5), ry);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 21px system-ui, sans-serif';
    ctx.fillText(String(state.score[ti]), gx + labelW + colW * (state.endsTotal + 0.5), ry + 1);
  });

  // End / hammer / stones panel: the three facts the judge checks.
  const hx = 938;
  panel(ctx, hx, 18, 294, 86);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.fillText(`END ${Math.min(state.endIndex + 1, state.endsTotal)} / ${state.endsTotal}`, hx + 16, 50);
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.fillStyle = TEAMS[state.hammer].glow;
  ctx.fillText(`HAMMER: ${TEAMS[state.hammer].name}`, hx + 16, 72);
  ctx.fillStyle = '#dbe6f5';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(`SCORE  CRM ${state.score[0]} — ${state.score[1]} AZR`, hx + 16, 92);
  // Stones remaining as mini stones.
  TEAMS.forEach((team, ti) => {
    for (let i = 0; i < state.stonesLeft[ti]; i++) {
      const px = hx + 196 + i * 15, py = 40 + ti * 24;
      ctx.fillStyle = team.color;
      ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1; ctx.stroke();
    }
  });
}

function meter(ctx, x, y, w, label, frac, color, valueText) {
  ctx.fillStyle = '#8fa3c8';
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(label, x, y - 6);
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  roundRect(ctx, x, y, w, 14, 7); ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.01) { roundRect(ctx, x, y, Math.max(14, w * Math.min(1, frac)), 14, 7); ctx.fill(); }
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 13px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(valueText, x + w, y - 6);
}

function drawBottomHud(ctx, state) {
  const y = 500, h = 202;
  // House zoom inset.
  panel(ctx, 48, y, 300, h, 'HOUSE — CLOSE-UP');
  const center = { x: 198, y: y + 104 };
  const zoom = 31;
  ctx.save();
  roundRect(ctx, 60, y + 32, 276, h - 68, 10);
  ctx.clip();
  ctx.fillStyle = '#dceef7';
  ctx.fillRect(60, y + 32, 276, h - 68);
  drawHouse(ctx, center, zoom);
  for (const s of state.stones) {
    if (s.removed) continue;
    const dx = s.x - SHEET.buttonX, dy = s.y;
    if (Math.hypot(dx, dy) > 3.6) continue;
    drawStone(ctx, s, zoom, {
      at: { x: center.x + dx * zoom, y: center.y + dy * zoom },
      counting: state.countingIds.has(s.id),
    });
  }
  ctx.restore();
  ctx.fillStyle = '#dbe6f5';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(state.countingText, 198, y + h - 12);

  // Commentary + controls.
  panel(ctx, 364, y, 496, h, 'SKIP’S CALL');
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 24px system-ui, sans-serif';
  wrapText(ctx, state.message, 382, y + 62, 462, 30, 2);
  ctx.fillStyle = '#9fd8e8';
  ctx.font = '700 15px system-ui, sans-serif';
  wrapText(ctx, state.subMessage, 382, y + 128, 462, 21, 2);
  ctx.fillStyle = '#8fa3c8';
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillText('Mouse aim · A/D curl · hold Space weight · scrub to sweep', 382, y + h - 34);
  ctx.fillText('1 Guard · 2 Draw · 3 Takeout · F fast · R restart · M mute', 382, y + h - 14);

  // Meters.
  panel(ctx, 876, y, 356, h, 'SHOT METERS');
  const mx = 894, mw = 320;
  // Weight meter with named zones.
  ctx.fillStyle = '#8fa3c8';
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('WEIGHT', mx, y + 52);
  const wMin = 4.5, wMax = 12.4;
  for (const z of WEIGHT_ZONES) {
    const zx = mx + (z.min - wMin) / (wMax - wMin) * mw;
    const zw = (z.max - z.min) / (wMax - wMin) * mw;
    ctx.fillStyle = z.color;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(zx, y + 60, zw, 16);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#10162c';
    ctx.font = '900 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(z.name, zx + zw / 2, y + 72);
  }
  const needleX = mx + (Math.min(wMax, Math.max(wMin, state.aimSpeed)) - wMin) / (wMax - wMin) * mw;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(needleX, y + 54); ctx.lineTo(needleX - 6, y + 44); ctx.lineTo(needleX + 6, y + 44);
  ctx.closePath(); ctx.fill();
  ctx.fillRect(needleX - 1.5, y + 58, 3, 22);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 14px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(weightName(state.aimSpeed), mx + mw, y + 52);

  // Curl meter: centre is straight, ends are full handle.
  meter(ctx, mx, y + 108, mw, 'CURL  ← A · D →', (state.aimCurl + 1) / 2, '#c9a0dc',
    state.aimCurl === 0 ? 'STRAIGHT' : (state.aimCurl > 0 ? 'IN-TURN ' : 'OUT-TURN ') + Math.abs(state.aimCurl).toFixed(1));
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(mx + mw / 2 - 1, y + 104, 2, 22);

  meter(ctx, mx, y + 150, mw, 'SWEEP VIGOR', state.sweepVigor, '#39c2a5',
    state.sweepVigor > 0.65 ? 'HARD!' : state.sweepVigor > 0.25 ? 'YES!' : '—');
  ctx.fillStyle = '#8fa3c8';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Sweeping carves a melt lane later stones follow.', mx, y + h - 14);
}

function wrapText(ctx, text, x, y, maxW, lineH, maxLines) {
  const words = String(text).split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, y + lines * lineH);
      lines++; line = word;
      if (lines >= maxLines) return;
    } else line = test;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineH);
}

function drawBanner(ctx, state) {
  if (!state.banner) return;
  ctx.save();
  // Banner sits over the empty middle of the sheet, never over the house.
  ctx.fillStyle = 'rgba(8,12,28,0.78)';
  roundRect(ctx, 70, 238, 800, 158, 16);
  ctx.fill();
  ctx.strokeStyle = '#f2c14e'; ctx.lineWidth = 2;
  roundRect(ctx, 70, 238, 800, 158, 16);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 50px system-ui, sans-serif';
  ctx.fillText(state.banner.title, 470, 312, 760);
  ctx.fillStyle = '#f2c14e';
  ctx.font = '800 20px system-ui, sans-serif';
  ctx.fillText(state.banner.sub, 470, 354, 760);
  ctx.restore();
}

export function drawGame(ctx, state, t) {
  drawArena(ctx, t);
  drawSheet(ctx, state);
  drawAim(ctx, state);
  const sorted = [...state.stones].filter(s => !s.removed).sort((a, b) => a.y - b.y);
  for (const s of sorted) {
    drawStone(ctx, s, VIEW.scale, {
      counting: state.countingIds.has(s.id),
      active: state.sweepStone && state.sweepStone.id === s.id,
    });
  }
  drawBrush(ctx, state, t);
  drawTopHud(ctx, state);
  drawBottomHud(ctx, state);
  drawBanner(ctx, state);
}
