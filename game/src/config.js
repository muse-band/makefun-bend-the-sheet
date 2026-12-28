// Sheet geometry, physics constants and team identity for Bend the Sheet.
// World units are metres-ish, deliberately arcade-scaled: a 34 x 9 sheet so
// the whole sheet, house and both teams read at a glance from above.

export const SHEET = {
  length: 34,
  width: 9,
  hackX: 2.0,
  hogNearX: 6.5,
  hogFarX: 22.5,
  buttonX: 29.5,
  teeX: 29.5,
  backX: 32.2,
  houseR: 2.2,
  stoneR: 0.42,
};

export const PHYSICS = {
  friction: 1.15,          // base deceleration, units/s^2
  curlAccel: 0.16,         // lateral accel at full handle, scaled by speed
  restitution: 0.92,       // stone-on-stone bounciness
  stopSpeed: 0.045,        // below this a stone is at rest
  sweepFrictionCut: 0.27,  // sweeping removes up to 27% of friction
  sweepCurlCut: 0.55,      // sweeping straightens up to 55% of the curl
  laneFrictionCut: 0.28,   // a carved melt lane removes 28% of friction
  lanePull: 0.20,          // melt lanes tug stones along their direction
  laneWidth: 0.55,
  maxSpeed: 13.5,
};

export const TEAMS = [
  { id: 0, name: 'CRIMSON', short: 'CRM', color: '#e33b4e', dark: '#8f1626', glow: '#ff7a86' },
  { id: 1, name: 'AZURE', short: 'AZR', color: '#2e7fe8', dark: '#144a8f', glow: '#7ab8ff' },
];

export const MATCH = {
  endsOptions: [2, 4, 6],
  defaultEnds: 4,
  stonesPerTeam: 6,
  difficulties: [
    { name: 'CLUB', aimError: 0.55, weightError: 0.55 },
    { name: 'PRO', aimError: 0.30, weightError: 0.30 },
    { name: 'WORLD', aimError: 0.16, weightError: 0.16 },
  ],
};

// Weight meter zones, in throw speed. Draw weight reaches the button;
// takeout weight arrives with enough pace to remove a stone and stay.
export const WEIGHT_ZONES = [
  { name: 'GUARD', min: 5.6, max: 7.3, color: '#39c2a5' },
  { name: 'DRAW', min: 7.3, max: 8.9, color: '#f2c14e' },
  { name: 'TAKEOUT', min: 8.9, max: 12.4, color: '#e33b4e' },
];

export function weightName(speed) {
  for (const z of WEIGHT_ZONES) if (speed >= z.min && speed < z.max) return z.name;
  return speed < WEIGHT_ZONES[0].min ? 'SOFT' : 'HEAVY';
}

// Speed that stops a stone after travelling `dist` on clean ice.
export function drawSpeedFor(dist) {
  return Math.sqrt(2 * PHYSICS.friction * Math.max(0, dist));
}
