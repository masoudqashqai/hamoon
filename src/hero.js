import { heroParts, sprite } from './art.js';
import parts from './art/hamoon.json';
import { GROUND_SCALE_Y, HIP_WIDTH, runningFoot, STRIDE } from './gait.js';
import { equipped, SPELLS, swingOffset } from './player.js';

const TAU = Math.PI * 2;
const clamp = n => Math.max(0, Math.min(1, n));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);
// The rig uses forward, anatomical right, and height above the ground.
const joint = (f, s, z) => ({ f, s, z });
const blend = (a, b, t) => joint(lerp(a.f, b.f, t), lerp(a.s, b.s, t), lerp(a.z, b.z, t));

function kneeFor(hip, ankle) {
  const f = ankle.f - hip.f, s = ankle.s - hip.s, z = ankle.z - hip.z;
  const length = Math.max(.01, Math.hypot(f, s, z));
  const along = f / length;
  const bend = Math.sqrt(Math.max(0, 10.4 ** 2 - (length / 2) ** 2)) / Math.sqrt(Math.max(.01, 1 - along * along));
  return joint((hip.f + ankle.f) / 2 + bend * (1 - along * along),
    (hip.s + ankle.s) / 2 - bend * along * s / length,
    (hip.z + ankle.z) / 2 - bend * along * z / length);
}

function stamp(ctx, part, view, x, y, w, h, flip, anchor = .5, base = .5, angle = 0) {
  const [sx, sy, sw, sh] = parts[part][view];
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(flip ? -1 : 1, 1);
  ctx.drawImage(heroParts, sx, sy, sw, sh, -anchor * w, -base * h, w, h);
  ctx.restore();
}

function segment(ctx, part, view, from, to, width, flip) {
  const dx = to.x - from.x, dy = to.y - from.y;
  const height = Math.max(width * .65, Math.hypot(dx, dy) + width * .44);
  stamp(ctx, part, view, from.x, from.y, width, height, flip, .5, width * .22 / height, Math.atan2(-dx, dy));
}

function scarfTail(ctx, start, end, ripple) {
  const dx = end.x - start.x, dy = end.y - start.y;
  const middle = dx * .53, fold = dy * .45 + ripple;
  ctx.save();
  ctx.translate(start.x, start.y);
  ctx.beginPath();
  ctx.moveTo(0, -1.7);
  ctx.bezierCurveTo(middle, fold - 3.2, dx * .8, dy - 1.7, dx, dy - 2);
  ctx.lineTo(dx * .95, dy + .5);
  ctx.bezierCurveTo(dx * .66, dy + 3, middle, fold + .8, 0, 1.5);
  ctx.closePath();
  ctx.fillStyle = '#843d2b';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(0, -.8);
  ctx.quadraticCurveTo(middle, fold - 2, dx * .88, dy - .2);
  ctx.strokeStyle = '#ae6542';
  ctx.lineWidth = .65;
  ctx.stroke();
  ctx.restore();
}

function actionHand(action, side, rest, hipZ) {
  let grip = rest, blade = joint(8, 1.5, -12);
  if (!action || action.kind === 'dodge') return { grip, blade };
  const prepare = ease(clamp(action.elapsed / action.startup));
  const stroke = action.active || Math.min(.09, action.recovery * .4);
  const swing = ease(clamp((action.elapsed - action.startup) / stroke));
  const settle = ease(clamp((action.elapsed - action.startup - stroke) / (action.duration - action.startup - stroke)));
  const reach = 1 - settle;
  if (action.kind === 'melee') {
    const armed = action.weapon !== 'fist', heavy = action.weapon === 'axe';
    const angle = swingOffset(action);
    if (side > 0) {
      const raised = joint(-3, 5, hipZ + (armed ? 14 : 9));
      const extended = joint(armed ? 11 : 15, 2 + 8 * Math.sin(angle), hipZ + (heavy ? 4 : 7));
      grip = blend(rest, blend(raised, extended, swing), prepare * reach);
      const radius = heavy ? 18 : 23;
      blade = blend(blade, blend(joint(-11, 3, 17), joint(radius * Math.cos(angle), radius * Math.sin(angle), -4), swing), prepare * reach);
    } else {
      grip = blend(rest, joint(heavy ? 6 : -2, heavy ? 3 : -7, hipZ + 6), prepare * reach);
    }
  } else if (action.kind === 'cast') {
    const cup = joint(4, side * 2, hipZ + 9);
    grip = blend(rest, blend(cup, joint(side < 0 ? 14 : 2, side * 3, hipZ + 11), swing), prepare * reach);
  } else if (action.kind === 'flask' && side > 0) {
    const drink = Math.min(prepare, 1 - ease(clamp((action.elapsed - action.startup - .04) / (action.recovery - .04))));
    grip = blend(rest, joint(4, 1.5, hipZ + 15), drink);
  }
  return { grip, blade };
}

// Compose each frame from the painted turnaround. The same finished silhouette
// supplies both the lit body and the cast shadow, including the equipped tool.
export function createHeroPainter() {
  const scale = 3, width = 112, height = 88, ox = 56, oy = 67;
  function layer() {
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    return canvas;
  }
  const body = layer(), shade = layer();
  const ctx = body.getContext('2d'), ink = shade.getContext('2d');

  return function prepareHero(player, time, opening, dead, light) {
    const { action, gaitWeight: gait } = player;
    const moving = player.moving && !action;
    const dx = action?.faceX ?? (moving ? player.travelX : player.faceX);
    const dy = action?.faceY ?? (moving ? player.travelY : player.faceY);
    const view = Math.round(Math.atan2(Math.abs(dx), dy) / (Math.PI / 4));
    const flip = dx < -.01;
    const project = p => ({ x: dx * p.f - dy * p.s, y: (dy * p.f + dx * p.s) * GROUND_SCALE_Y - p.z });
    const phase = player.runDistance / STRIDE;
    const down = dead ? 1 : opening === null ? 0 : 1 - ease(clamp((opening - .32) / 1.05));
    const rolling = action?.kind === 'dodge';
    const turn = rolling ? clamp(action.elapsed / action.active) : 0;
    const tuck = rolling ? 1 - ease(clamp((action.elapsed - action.active) / action.recovery)) : down;
    const weight = gait * (1 - tuck);
    const hipZ = 23.2 - 11.8 * tuck - weight * (3.4 + 1.4 * Math.cos((phase - .13) * TAU * 2));
    const hip = joint(0, .45 * weight * Math.sin(phase * TAU), hipZ);
    const thrust = action?.kind === 'melee' ? 3 * Math.sin(Math.PI * clamp(action.elapsed / action.duration)) : 0;
    const neck = joint(1.1 + 3.2 * weight + thrust + 4 * tuck, hip.s, hipZ + 12.6 - 4.5 * tuck + .3 * Math.sin(time * 3.3) * (1 - weight));
    const feet = [], legs = [], arms = [], rollBounds = [];
    for (const side of [-1, 1]) {
      const foot = runningFoot(player.runDistance, side);
      const along = foot.forward * weight;
      const facingDot = dx * player.travelX + dy * player.travelY;
      const cross = dx * player.travelY - dy * player.travelX;
      const sole = joint(along * facingDot - 2 * tuck, side * HIP_WIDTH + along * cross, foot.height * weight);
      const ankle = joint(sole.f - .8, sole.s, sole.z + 2.7);
      const socket = joint(hip.f, side * 2.8 + hip.s, hip.z);
      const knee = kneeFor(socket, ankle);
      const base = project(sole);
      rollBounds.push(base, project(knee));
      feet.push({ x: base.x, y: (base.y + sole.z) / GROUND_SCALE_Y, lift: sole.z });
      legs.push({ depth: dy * sole.f + dx * sole.s, draw() {
        segment(ctx, 'thigh', view, project(socket), project(knee), 5.3, flip);
        segment(ctx, 'shin', view, project(knee), project(ankle), 3.8, flip);
        const boot = parts.boot[view];
        const bw = [3.9, 5.8, 7.1, 5.8, 3.9][view];
        const bootAngle = dx * clamp(sole.z / 5) * (.55 - .032 * sole.f);
        const heel = project(ankle);
        stamp(ctx, 'boot', view, heel.x, heel.y, bw, 4.6, flip, boot[4], 1 - 2.7 / 4.6, bootAngle);
      } });

      const swing = -side * Math.cos(TAU * phase);
      const upper = -.22 + weight * (.82 * swing - .18);
      const lower = upper + .38 + weight * .94 + tuck * .9;
      const shoulder = joint(neck.f - .8, neck.s + side * 4.4, neck.z - 1.3);
      let elbow = joint(shoulder.f + 7 * Math.sin(upper), side * 5.2, shoulder.z - 7 * Math.cos(upper));
      const rest = joint(elbow.f + 7 * Math.sin(lower), side * 5.2, elbow.z - 7 * Math.cos(lower));
      const { grip, blade } = actionHand(action, side, rest, hipZ);
      const liftArm = Math.min(1, Math.hypot(grip.f - rest.f, grip.z - rest.z) / 8);
      elbow = blend(elbow, joint((shoulder.f + grip.f) / 2 - 2, side * 6.3, (shoulder.z + grip.z) / 2 - 2.7), liftArm);
      const hand = project(grip);
      rollBounds.push(hand, project(elbow));
      arms.push({ depth: side * dx, draw() {
        segment(ctx, 'sleeve', view, project(shoulder), project(elbow), 4.6, flip);
        segment(ctx, 'wrap', view, project(elbow), hand, 3.3, flip);
        const weapon = action?.weapon ?? equipped(player).kind;
        if (side > 0 && !tuck && (!action || action.kind === 'melee') && weapon !== 'fist') {
          const tip = project(blade);
          const size = Math.max(8, Math.hypot(tip.x, tip.y) * .95);
          sprite(ctx, weapon, hand.x, hand.y, { width: size, anchor: .09, base: .91, rotation: Math.atan2(tip.y, tip.x) + Math.PI / 4 });
        }
        if (side > 0 && action?.kind === 'flask') sprite(ctx, action.flask, hand.x, hand.y, { height: 6, base: .6 });
        if (side < 0 && action?.kind === 'cast') {
          const radius = 2 + 4 * Math.sin(Math.PI * clamp(action.elapsed / action.duration));
          const glow = ctx.createRadialGradient(hand.x, hand.y, 0, hand.x, hand.y, radius);
          glow.addColorStop(0, '#fff3ce'); glow.addColorStop(.4, SPELLS[action.spell].color); glow.addColorStop(1, '#0000');
          ctx.fillStyle = glow;
          ctx.fillRect(hand.x - radius, hand.y - radius, 2 * radius, 2 * radius);
        }
      } });
    }
    ctx.setTransform(scale, 0, 0, scale, ox * scale, oy * scale);
    ctx.clearRect(-ox, -oy, width, height);
    ctx.save();
    const collar = project(neck), hem = project(joint(-weight, hip.s, hip.z - 5.5));
    let support = feet[0].lift < feet[1].lift ? feet[0] : feet[1];
    if (feet[0].lift === feet[1].lift) support = { x: 0, y: 0, lift: 0 };
    if (down || (rolling && turn < 1)) {
      const angle = rolling ? (flip ? -1 : 1) * turn * TAU : -1.42 * down;
      const radius = 11, sin = Math.sin(angle), cos = Math.cos(angle);
      rollBounds.push({ x: collar.x, y: collar.y - 5.3, radius: 6.4 });
      const contacts = rollBounds.map(p => ({
        x: p.x * cos - (p.y + radius) * sin,
        y: p.x * sin + (p.y + radius) * cos - radius + (p.radius || 0),
      }));
      const lowest = contacts.reduce((a, b) => a.y > b.y ? a : b);
      ctx.translate(0, -radius - lowest.y);
      ctx.rotate(angle);
      ctx.translate(0, radius);
      support = { x: lowest.x, y: 0, lift: 0 };
      feet.splice(0, feet.length, support);
    }
    legs.sort((a, b) => a.depth - b.depth).forEach(leg => leg.draw());
    arms.sort((a, b) => a.depth - b.depth);
    arms[0].draw();
    const flutter = Math.sin(phase * TAU - .6) * weight + Math.sin(time * 2.5) * .3;
    const scarf = () => scarfTail(ctx, collar, project(joint(neck.f - 4 - 9 * weight, -4.5 - flutter, neck.z - 6 + weight * 6 + flutter)), flutter);
    if (dy >= 0) scarf();
    segment(ctx, 'coat', view, collar, hem, [14, 13.2, 10.1, 12.7, 14][view], flip);
    if (dy < 0) scarf();
    stamp(ctx, 'head', view, collar.x, collar.y + .6, 12.9, 13.2, flip, .5, .95, dx * (.055 * weight + .13 * tuck));
    arms[1].draw();
    ctx.restore();

    ink.globalCompositeOperation = 'source-over';
    ink.clearRect(0, 0, shade.width, shade.height);
    ink.drawImage(body, 0, 0);
    ink.globalCompositeOperation = 'source-in';
    ink.fillStyle = '#211728';
    ink.fillRect(0, 0, shade.width, shade.height);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.globalAlpha = light.power * .62;
    const tint = ctx.createLinearGradient(-14 * Math.sign(light.dx), -42, 13 * Math.sign(light.dx), -4);
    tint.addColorStop(0, light.fire ? '#ffcd86' : '#c1e3e5'); tint.addColorStop(.55, '#0000'); tint.addColorStop(1, '#261824');
    ctx.fillStyle = tint;
    ctx.fillRect(-ox, -oy, width, height);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    return {
      feet, draw(scene) {
        scene.save();
        if (player.hurt > 0) scene.globalAlpha *= .75 + .25 * Math.abs(Math.cos(time * 44));
        scene.drawImage(body, player.x - ox, player.y - oy, width, height);
        scene.restore();
      },
      shadow(scene) {
        scene.save();
        scene.translate(player.x + support.x + light.dx * support.lift, player.y + support.y + light.dy * support.lift);
        scene.transform(1, 0, -light.dx, -light.dy, 0, 0);
        scene.globalAlpha *= light.opacity * .75;
        scene.drawImage(shade, -ox - support.x, -oy - support.y * GROUND_SCALE_Y + support.lift, width, height);
        scene.restore();
      },
    };
  };
}
