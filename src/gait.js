import frames from './art/hamoon.json' with { type: 'json' };

export const STRIDE = 62;
export const GROUND_SCALE_Y = .76;
export const HERO_SCALE = .30;
const directions = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];

export function facingName(x, y) {
  return directions[(Math.round(Math.atan2(y, x) * 4 / Math.PI) + 8) % 8];
}

export function runningFrame(distance) {
  return Math.floor(distance * 8 / STRIDE) % 8;
}

// Each exposure has its own painted sole and pelvis registration. Footfalls
// sample the two contact exposures in the same atlas the renderer uses.
export function footfall(player, travelled, side, overshoot) {
  const name = facingName(travelled.x, travelled.y) + '/run' + (side < 0 ? 4 : 0);
  const [, , width, , pivot, sole] = frames[name];
  return {
    x: player.x - travelled.x * overshoot + (sole - pivot) * width * HERO_SCALE,
    y: player.y - travelled.y * overshoot,
    angle: Math.atan2(travelled.y, travelled.x), side,
  };
}
