import { sprite } from './art.js';
import frames from './art/hamoon.json';
import { facingName, GROUND_SCALE_Y, HERO_SCALE, runningFrame, STRIDE } from './gait.js';
import { equipped, SPELLS, swingOffset } from './player.js';

function poseName(player, opening, dead) {
  if (dead) return 'down';
  if (opening !== null) return opening < .48 ? 'down' : opening < 1.15 ? 'kneel' : 'idle';
  const action = player.action;
  if (!action) return player.moving ? 'run' + runningFrame(player.runDistance) : 'idle';
  const { elapsed, startup, active, recovery } = action;
  switch (action.kind) {
    case 'melee':
      if (elapsed < startup) return action.weapon === 'axe' ? 'heave' : 'windup';
      if (elapsed < startup + active) return action.weapon === 'axe' ? 'cleave' : 'strike';
      return elapsed < startup + active + recovery * .75 ? 'follow' : 'idle';
    case 'cast': return elapsed < startup ? 'focus' : 'cast';
    case 'flask': return elapsed < startup * .45 ? 'focus' : 'drink';
    case 'dodge': return elapsed < active * .18 || elapsed > active ? 'kneel' : 'roll';
    default: return 'idle';
  }
}

function paintEquipment(ctx, player, pose, hand, dx, dy) {
  const action = player.action;
  if (pose === 'focus' || pose === 'cast') {
    if (action?.kind !== 'cast') return;
    const r = 3 + 4 * Math.sin(Math.PI * Math.min(1, action.elapsed / action.duration));
    const glow = ctx.createRadialGradient(hand.x, hand.y, 0, hand.x, hand.y, r);
    glow.addColorStop(0, '#fff0d5');
    glow.addColorStop(.4, SPELLS[action.spell].color);
    glow.addColorStop(1, '#0000');
    ctx.fillStyle = glow;
    ctx.fillRect(hand.x - r, hand.y - r, 2 * r, 2 * r);
    return;
  }
  if (pose === 'drink') {
    sprite(ctx, action.flask, hand.x, hand.y, { height: 6, base: .64 });
    return;
  }
  if (['down', 'roll', 'kneel'].includes(pose)) return;
  const kind = action?.weapon ?? equipped(player).kind;
  if (kind === 'fist') return;
  const sign = dx < -.25 ? -1 : 1;
  let angle = Math.atan2(7 + dy * 4, sign * 11);
  let length = kind === 'axe' ? 16 : 17;
  if (pose === 'windup' || pose === 'heave') angle = Math.atan2(-14, -sign * 6);
  if (pose === 'strike' || pose === 'cleave') {
    const sweep = Math.atan2(dy, dx) + swingOffset(action);
    angle = Math.atan2(Math.sin(sweep) * GROUND_SCALE_Y + .15, Math.cos(sweep));
    length += 4;
  }
  if (pose === 'follow') angle = Math.atan2(.65 + dy * .3, -sign * .7);
  sprite(ctx, kind, hand.x, hand.y, { width: length, anchor: .09, base: .91, rotation: angle + Math.PI / 4 });
}

// All eight directions have independent, complete paintings. Mirroring a view
// would move the clay mask's left-cheek fracture onto the opposite cheek.
export function heroFrame(player, time, opening, dead, light) {
  const { action } = player;
  const running = player.moving && !action;
  const dx = action?.faceX ?? (running ? player.travelX : player.faceX);
  const dy = action?.faceY ?? (running ? player.travelY : player.faceY);
  const pose = poseName(player, opening, dead);
  const name = facingName(dx, dy) + '/' + pose;
  const [, , w, h, pivot, sole, gripX, gripY] = frames[name];
  const step = player.runDistance / (STRIDE / 2) % 1;
  const flight = pose.startsWith('run') && step > .65 ? 1.2 * Math.sin((step - .65) / .35 * Math.PI) : 0;
  const footX = player.x + (sole - pivot) * w * HERO_SCALE;
  const hand = { x: player.x + (gripX - pivot) * w * HERO_SCALE, y: player.y + (gripY - 1) * h * HERO_SCALE - flight };
  const style = { scale: HERO_SCALE, light };
  return {
    footX, flight,
    shadow(ctx) {
      sprite(ctx, name, player.x + flight * light.dx, player.y + flight * light.dy, { ...style, shadowOnly: true });
    },
    draw(ctx) {
      ctx.save();
      if (player.hurt > 0) ctx.globalAlpha *= .75 + .25 * Math.abs(Math.cos(time * 44));
      sprite(ctx, name, player.x, player.y - flight, style);
      paintEquipment(ctx, player, pose, hand, dx, dy);
      ctx.restore();
    },
  };
}
