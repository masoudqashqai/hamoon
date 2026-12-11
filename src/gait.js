// Distances are world pixels. A stance foot travels backward relative to the hip
// by exactly the distance the runner travels forward over the same interval.
export const STRIDE = 62;
export const GROUND_SCALE_Y = .76;
const STANCE = .42;
const REACH = STRIDE * STANCE / 2;
export const HIP_WIDTH = 3.2;

export function runningFoot(distance, side) {
  const phase = (distance / STRIDE + (side < 0 ? .5 : 0)) % 1;
  if (phase < STANCE) return { forward: REACH - STRIDE * phase, height: 0 };
  const t = (phase - STANCE) / (1 - STANCE);
  const ease = t * t * (3 - 2 * t);
  // Match the stance velocity at toe-off and at the next heel strike.
  const forward = REACH * (2 * ease - 1) - STRIDE * (1 - STANCE) * t * (1 - t) * (1 - 2 * t);
  return { forward, height: 10.5 * Math.sin(Math.PI * t) * (1.3 - .6 * t) };
}

export function footfall(player, travelled, side, overshoot) {
  const ahead = REACH - overshoot;
  return {
    x: player.x + travelled.x * ahead - travelled.y * side * HIP_WIDTH,
    y: player.y + travelled.y * ahead + travelled.x * side * HIP_WIDTH,
    angle: Math.atan2(travelled.y, travelled.x), side,
  };
}
