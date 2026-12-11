import { createDungeonArt } from './dungeon-art.js';
import { TILE } from './world.js';
import { equipped, handPosition, SPELLS, swingOffset, WEAPONS } from './player.js';
import { cover, sand, paintSurface, sprite } from './art.js';

const TAU = Math.PI * 2;
const SCENE_INK = '#18131a';
// Foreshorten distances on the ground, keeping the height of standing figures.
const GROUND_SCALE_Y = .76;

function upright(ctx, groundY, draw) {
  ctx.save();
  ctx.translate(0, groundY);
  ctx.scale(1, 1 / GROUND_SCALE_Y);
  ctx.translate(0, -groundY);
  draw();
  ctx.restore();
}

function paintTracks(ctx, tracks, time) {
  for (const track of tracks) {
    const fade = 1 - (time - track.time) / 8;
    if (fade <= 0) continue;
    ctx.save();
    ctx.translate(track.x, track.y);
    ctx.rotate(track.angle);
    ctx.globalAlpha = fade * .56;
    ctx.fillStyle = track.salt ? '#a48671' : '#855535';
    ctx.beginPath();
    ctx.ellipse(1.2, 0, 2.4, 1.35, 0, 0, TAU);
    ctx.ellipse(-2.2, 0, 1.05, 1.1, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = track.salt ? '#f5e1b8' : '#e5b580';
    ctx.fillRect(-2, 1, 3.8, .65);
    ctx.restore();
  }
}

function hash(x, y, d = 0) {
  let value = Math.imul(x + 411, 0x85ebca6b) ^ Math.imul(y + 317, 0xc2b2ae35) ^ Math.imul(d + 91, 0x27d4eb2d);
  value = Math.imul(value ^ (value >>> 15), 0x85ebca6b);
  return ((value ^ (value >>> 13)) >>> 0) / 4294967296;
}

function brush(ctx) {
  const rect = (x, y, width, height, ink) => {
    ctx.fillStyle = ink;
    ctx.fillRect(Math.floor(x), Math.floor(y), width, height);
  };
  const shape = (points, ink) => {
    ctx.fillStyle = ink;
    ctx.beginPath();
    points.forEach(([x, y], i) => i ? ctx.lineTo(Math.round(x), Math.round(y)) : ctx.moveTo(Math.round(x), Math.round(y)));
    ctx.closePath();
    ctx.fill();
  };
  const disc = (x, y, rx, ry, ink) => {
    const points = Array.from({ length: 12 }, (_, i) => [
      x + Math.cos(i * TAU / 12) * rx, y + Math.sin(i * TAU / 12) * ry,
    ]);
    shape(points, ink);
  };
  return { rect, shape, disc };
}

function shadow(ctx, x, y, rx, ry, ink) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const shade = ctx.createRadialGradient(0, 0, .18, 0, 0, 1);
  shade.addColorStop(0, ink);
  shade.addColorStop(1, ink.slice(0, 7) + '00');
  ctx.fillStyle = shade;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

function glow(ctx, x, y, size, color) {
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, size);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, color.slice(0, 7) + '00');
  ctx.fillStyle = gradient;
  ctx.fillRect(x - size, y - size, size * 2, size * 2);
}

function sparkleLight(ctx, x, y, size, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.quadraticCurveTo(x + .4, y - .4, x + size * .8, y);
  ctx.quadraticCurveTo(x + .4, y + .4, x, y + size);
  ctx.quadraticCurveTo(x - .4, y + .4, x - size * .8, y);
  ctx.quadraticCurveTo(x - .4, y - .4, x, y - size);
  ctx.fill();
}

function sparkle(b, x, y, ink, size = 3) {
  b.shape([[x, y - size], [x + size * .5, y], [x, y + size], [x - size * .5, y]], ink);
}

// Bake the salt shore once. A feathered, irregular shoreline joins the salt to the dunes.
function desertGround(world) {
  const ground = document.createElement('canvas');
  ground.width = world.width * TILE;
  ground.height = world.height * TILE;
  const ctx = ground.getContext('2d');
  ctx.drawImage(sand, 0, 0, ground.width, ground.height);
  const shore = document.createElement('canvas');
  shore.width = ground.width;
  shore.height = ground.height;
  const salt = shore.getContext('2d');
  for (let ty = 0; ty < world.height; ty++) {
    for (let tx = 0; tx < world.width; tx++) {
      if (world.tiles[ty][tx] !== 's') continue;
      const x = (tx + .5) * TILE, y = (ty + .5) * TILE;
      const patch = salt.createRadialGradient(x, y, 15, x, y, 35 + hash(tx, ty) * 10);
      patch.addColorStop(0, '#fff');
      patch.addColorStop(1, '#fff0');
      salt.fillStyle = patch;
      salt.fillRect(x - 46, y - 46, 92, 92);
    }
  }
  salt.globalCompositeOperation = 'source-in';
  const crust = document.createElement('canvas');
  crust.width = crust.height = 4 * TILE;
  const surface = crust.getContext('2d');
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) paintSurface(surface, 's', x, y, true);
  salt.fillStyle = salt.createPattern(crust, 'repeat');
  salt.fillRect(0, 0, shore.width, shore.height);
  ctx.globalAlpha = .18;
  ctx.drawImage(shore, 0, 0);
  ctx.globalAlpha = 1;
  // Group adjacent solid tiles into formations. Their bases follow the collision map.
  const rockTiles = world.tiles.map(row => [...row].map(tile => tile === '#'));
  const formations = [];
  for (let ty = 0; ty < world.height; ty++) {
    for (let tx = 0; tx < world.width; tx++) {
      if (!rockTiles[ty][tx]) continue;
      let columns = 0, rows = 1;
      while (columns < 8 && rockTiles[ty][tx + columns]) columns++;
      while (rows < 6 && rockTiles[ty + rows]?.slice(tx, tx + columns).every(Boolean)) rows++;
      for (let y = ty; y < ty + rows; y++) rockTiles[y].fill(false, tx, tx + columns);
      const width = columns * TILE;
      const name = rows >= columns ? 'spire' : 'mesa';
      const height = rows * TILE + Math.min(width * .21, 34);
      formations.push({ name, x: (tx + columns / 2) * TILE, y: (ty + rows) * TILE, width, height, flip: hash(tx, ty) > .5 });
    }
  }
  return { ground, formations };
}

const sunlight = { dx: .8, dy: .32, opacity: .31, power: .18, fire: true };
const vaultLight = { dx: .45, dy: .26, opacity: .32, power: .18, fire: false };

function incidentLight(x, y, lamps, desert) {
  if (desert) return sunlight;
  let dx = 0, dy = 0, warm = 0, total = 0, best = 0;
  for (const lamp of lamps) {
    const lx = x - lamp.x, ly = y - lamp.y;
    const distance = Math.hypot(lx, ly);
    if (distance >= lamp.radius) continue;
    const strength = 1 - distance / lamp.radius;
    const weight = strength * strength;
    const length = Math.max(20, distance);
    dx += lx / length * weight;
    dy += ly / length * weight;
    if (lamp.fire) warm += weight;
    total += weight;
    best = Math.max(best, strength);
  }
  if (!total) return vaultLight;
  return {
    dx: vaultLight.dx * (1 - best) + dx / total * best * 1.15,
    dy: vaultLight.dy * (1 - best) + dy / total * best * .66,
    opacity: vaultLight.opacity + .2 * best, power: vaultLight.power + .41 * best, fire: warm > total / 2,
  };
}

function lightPool(ctx, lamp, time) {
  ctx.save();
  ctx.translate(lamp.x, lamp.y + 5);
  ctx.scale(1, .7);
  const flicker = lamp.fire ? 1 + .026 * Math.sin(time * 9 + lamp.x) + .014 * Math.sin(time * 17) : 1;
  ctx.globalCompositeOperation = 'screen';
  glow(ctx, 0, 0, lamp.radius * flicker, lamp.fire ? '#ff993366' : '#81c9e64c');
  ctx.restore();
}

function wallLamp(ctx, lamp, time) {
  const pulse = Math.sin(time * 8 + lamp.x);
  glow(ctx, lamp.x, lamp.y - 5, 23 + pulse, '#ff9c4963');
  sprite(ctx, 'brazier', lamp.x, lamp.y, { width: 9, stretch: .87 + pulse * .045 });
  sparkleLight(ctx, lamp.x, lamp.y - 6, 2 + pulse * .5, '#fff0bd');
}

// Light dropping through the qanat shaft catches particles above the ground.
function shaft(ctx, x, y, time) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalCompositeOperation = 'screen';
  ctx.transform(1, 0, .39, 1, 0, 0);
  const wash = ctx.createLinearGradient(-18, 0, 18, 0);
  wash.addColorStop(0, '#a4d9ef00');
  wash.addColorStop(.42, '#addef11a');
  wash.addColorStop(.55, '#c6e7ed23');
  wash.addColorStop(1, '#a4d9ef00');
  ctx.fillStyle = wash;
  ctx.fillRect(-18, -95, 36, 90);
  for (let i = 0; i < 10; i++) {
    const age = (time * .17 + i * .137) % 1;
    ctx.globalAlpha = Math.sin(age * Math.PI) * .59;
    ctx.fillStyle = '#e7e1be';
    ctx.fillRect(Math.sin(i * 5 + age * 4) * 13, -88 + age * 80, .75, .75);
  }
  ctx.restore();
}

function facing(dx, dy) {
  if (Math.abs(dx) < .38) return dy < 0 ? 'N' : 'S';
  if (Math.abs(dy) < .38) return 'E';
  return dy < 0 ? 'NE' : 'SE';
}

function heldTool(ctx, kind, x, y, direction, size) {
  // The atlas shows each grip at the lower left and each blade pointing up-right.
  sprite(ctx, kind, x, y, { width: size, anchor: .09, base: .91, rotation: direction + Math.PI / 4 });
}

const heroGait = ['1', '1to2', '2to1', '2', '2to3', '3to2', '3', '3to4', '4to3', '4', '4to1', '1to4'];
const handOffsets = [4, 6, 8, 3];

function paintPlayer(ctx, player, time, opening, dead, light, shadowPass = false) {
  const { action, x, y } = player;
  const { faceX: dx, faceY: dy } = action || player;
  const dir = facing(dx, dy), flip = dx < -.38;
  const aim = Math.atan2(dy, dx);
  const kind = action?.weapon ?? equipped(player).kind;
  const elapsed = action?.elapsed ?? 0;
  let pose = 'idle', stretch = 1, rotation = 0, lift = 0, thrust = 0;

  if (action?.kind === 'melee') {
    const windup = elapsed < action.startup;
    const cut = elapsed < action.startup + action.active;
    if (kind === 'sword') pose = windup ? 'windup' : cut ? 'cut' : 'follow';
    else if (kind === 'axe') pose = windup ? 'axeWindup' : cut ? 'axeCut' : 'axeFollow';
    else pose = cut && !windup ? 'reach' : 'brace';
    const activeTime = Math.max(0, Math.min(1, (elapsed - action.startup) / action.active));
    const returnTime = Math.max(0, (elapsed - action.startup - action.active) / action.recovery);
    thrust = windup ? -1.6 * elapsed / action.startup
      : cut ? -1.6 + 5.1 * Math.sin(activeTime * Math.PI / 2) : 3.5 * (1 - returnTime);
    if (!shadowPass && kind !== 'fist' && !windup && cut) {
      const current = aim + swingOffset(action);
      const previous = aim + swingOffset(action, Math.max(action.startup, elapsed - .05));
      const radius = WEAPONS[kind].reach * .84;
      ctx.save();
      ctx.translate(x + dx * thrust, y - 24);
      ctx.scale(1, .53);
      ctx.beginPath();
      ctx.arc(0, 0, radius, current, previous);
      ctx.arc(0, 0, radius - 1.5, previous, current, true);
      ctx.closePath();
      ctx.fillStyle = kind === 'axe' ? '#ffd791a6' : '#f7eed4a3';
      ctx.fill();
      ctx.restore();
    }
  } else if (action?.kind === 'cast') {
    pose = elapsed < action.startup ? 'focus' : 'release';
    thrust = elapsed < action.startup ? -1 : 2;
  } else if (action?.kind === 'flask') {
    pose = 'focus';
  } else if (action?.kind === 'dodge') {
    pose = elapsed < action.active ? 'roll' : 'kneel';
    const turn = Math.min(1, elapsed / action.active);
    rotation = (dx < 0 ? -1 : 1) * turn * TAU;
    lift = Math.sin(turn * Math.PI) * 8;
    stretch = .78 + .22 * Math.min(1, Math.max(0, elapsed - action.active) / action.recovery);
  }
  if (dead || opening !== null) {
    const rise = dead ? 0 : Math.min(1, Math.max(0, (opening - .4) / .86));
    rotation = -1.35 * (1 - rise);
    stretch = .65 + .35 * rise;
    pose = rise < 1 ? 'kneel' : 'idle';
  }
  // walk accumulates one unit per four world pixels. Two 30-pixel footfalls
  // complete a cycle, so the passing poses stay aligned with the step sounds.
  const cycle = player.walk / 15 % 1;
  const gait = player.moving ? heroGait[Math.floor(cycle * heroGait.length)] : '0';
  const frame = pose === 'idle' ? dir + gait : dir + '-' + pose;
  const bob = player.moving ? -.95 * Math.sin(cycle * TAU) ** 2 : Math.sin(time * 3.2) * .36;
  const px = x + dx * thrust, py = y + dy * thrust - lift + bob;
  if (shadowPass) {
    // Rolls pivot around the torso, 17 pixels above the standing foot.
    const footHeight = lift - bob + 17 * (1 - Math.cos(rotation));
    const footX = px - 17 * Math.sin(rotation);
    shadow(ctx, x, y + 1, 11, 4, '#21132497');
    sprite(ctx, frame, footX + footHeight * light.dx, y + dy * thrust + footHeight * light.dy, { scale: .425, flip, rotation, stretch, light, shadowOnly: true });
    return;
  }
  ctx.save();
  ctx.translate(px, py - 17);
  ctx.rotate(rotation);
  if (player.hurt > 0) ctx.globalAlpha = .68 + .32 * Math.abs(Math.cos(time * 44));
  sprite(ctx, frame, 0, 17, { scale: .425, flip, stretch, light });
  ctx.restore();
  if (dead || opening !== null || action?.kind === 'dodge') return;
  const sign = flip ? -1 : 1;
  if (action?.kind === 'cast') {
    const releasing = elapsed >= action.startup;
    const size = releasing ? Math.max(0, 9 * (1 - (elapsed - action.startup) / action.recovery)) : 3 + 8 * elapsed / action.startup;
    const cx = releasing ? px + (dir === 'N' || dir === 'S' ? 12 : 20) * sign : px + sign * 3;
    const cy = py - (dir === 'N' ? 31 : 25);
    glow(ctx, cx, cy, size + 4, SPELLS[action.spell].color + 'cf');
    if (!releasing) {
      sparkleLight(ctx, cx, cy, size * .5, SPELLS[action.spell].color);
    }
  } else if (action?.kind === 'flask') {
    sprite(ctx, action.flask, px + sign * 5, py - 26, { height: 9, rotation: -.35 * sign });
  } else if (kind !== 'fist' && !action) {
    const step = cycle * 4, key = Math.floor(step);
    const hand = player.moving ? handOffsets[key] + (handOffsets[(key + 1) % 4] - handOffsets[key]) * (step - key) : 4;
    heldTool(ctx, kind, px + sign * hand, py - 16, flip ? 2.15 : .99, 17);
  }
}

const objectArt = {
  cistern: ['cistern', 79], kiln: ['kiln', 56], bucket: ['bucket', 32],
  grate: ['grate', 30], steps: ['steps', 37], salt: ['saltRidge', 86],
  'ash-lift': ['bucket', 35], 'sluice-dial': ['sluice', 43],
  entrance: ['fissure', 103], ending: ['carving', 81], checkpoint: ['brazier', 30],
};

function paintObject(ctx, b, obj, game, light, shadowPass = false) {
  const { x, y, type } = obj;
  if (type === 'threshold') return;
  const wave = Math.sin(game.time * 2.6 + x);
  let name, width, base = .94, hover = 0;
  if (type === 'item' || type === 'key') {
    name = obj.item || obj.key;
    width = { sword: 26, axe: 26, health: 12, mana: 8, copper: 18, stone: 18 }[name];
    hover = 2 + wave * 1.7;
    if (!shadowPass) sparkle(b, x + width * .5, y - 15 - hover, '#ffdc9b', 1.8);
  } else if (type === 'gate') {
    name = !game.flags.gateOpen || game.flags.arenaLocked ? 'gateShut' : 'gateOpen';
    width = TILE * 3;
  } else if (type === 'npc') {
    name = game.dialogue?.id === 'oldman' && game.dialogue.index === 4 ? 'elderReady' : 'elder';
    width = 43;
  } else if (type === 'inscription') {
    name = obj.spell + 'Tablet';
    width = 32;
    if (!shadowPass) glow(ctx, x, y - 9, 23, SPELLS[obj.spell].color + '59');
  } else {
    [name, width] = objectArt[obj.id] || objectArt[obj.landmark] || objectArt[type];
    if (name === 'saltRidge') base = .8;
    if (!shadowPass && type === 'checkpoint') glow(ctx, x, y - 10, 34 + wave * 2, '#ffc37584');
  }
  if (shadowPass) {
    if (name === 'grate') return;
    shadow(ctx, x + 1, y - width * .035, width * .48, Math.max(2, width * .13), '#26192186');
    if (name !== 'cistern' && name !== 'saltRidge') {
      sprite(ctx, name, x + hover * light.dx, y + hover * light.dy, { width, base, light, shadowOnly: true });
    }
    return;
  }
  // The grate lies flush with the cistern floor.
  sprite(ctx, name, x, y - hover, { width, base, light, stretch: name === 'grate' ? .64 : 1 });
  if (type === 'gate' && name === 'gateShut') {
    if (game.flags.copperTurn) glow(ctx, x - 13, y - 34, 8, '#ffb858c4');
    if (game.flags.stoneTurn) glow(ctx, x + 13, y - 34, 8, '#d3ffe2ce');
  }
}

const enemyWidths = { skeleton: 32, snake: 32, bat: 34, spider: 31, rat: 25, scorpion: 34, boss: 75 };
const strideLength = { skeleton: 10, snake: 7, bat: 6, rat: 6, spider: 6, scorpion: 7, boss: 14 };
const creatureGait = ['0', '0to1', '1to0', '1', '1to2', '2to1', '2', '2to1', '1to2', '1', '1to0', '0to1'];

function paintEnemy(ctx, b, enemy, time, light, shadowPass = false) {
  const { x, y, kind, phase } = enemy;
  const boss = kind === 'boss';
  const flying = kind === 'bat' || boss;
  const beat = time * (kind === 'bat' ? 12 : 4) + enemy.homeX;
  const stride = flying ? beat : enemy.stride / strideLength[kind];
  const progress = 1 - enemy.phaseTime / (enemy.phaseDuration || 1);
  const walking = phase === 'hunt' || phase === 'idle' || phase === 'recover' && kind === 'rat';
  let frame = kind + (walking || flying ? creatureGait[Math.floor(stride * 3) % creatureGait.length] : '0');
  let lean = 0, thrust = 0;
  let lift = flying ? (kind === 'bat' ? 9 : 5) + Math.sin(stride * Math.PI / 2) * 2 : 0;
  const lunge = Math.sin(progress * Math.PI);
  if (phase === 'windup' || phase === 'attack') {
    const striking = phase === 'attack';
    frame = kind + (striking ? 4 : 3);
    if (boss && enemy.attackKind !== 'sweep') {
      const first = enemy.attackKind === 'rush' ? 0 : 2;
      frame = 'jinn' + (first + Number(striking));
    }
    thrust = striking ? lunge * (boss ? 6 : 3) - 2 * (1 - progress) : -2 * progress;
    lean = striking ? .07 * lunge - .045 * (1 - progress) : -.045 * progress;
    if (kind === 'bat') lift += striking ? 3 * (1 - progress) - 6 * lunge : 3 * progress;
  } else if (phase === 'stagger') {
    frame = kind + '1';
    thrust = -3 * (1 - progress);
    lean = -.13 * (1 - progress);
  } else if (phase === 'recover' && boss) {
    frame = 'jinn4';
    lift *= .5;
  }
  const flip = enemy.faceX < 0;
  const width = enemyWidths[kind] * (boss && !enemy.awake ? .62 : 1);
  const style = { scale: width / 140, base: .93, flip, light, rotation: flip ? -lean : lean };
  const px = x + enemy.faceX * thrust, py = y + enemy.faceY * thrust;
  if (shadowPass) {
    shadow(ctx, x, y + 1, enemy.radius * 1.28, enemy.radius * .46, '#1813228a');
    sprite(ctx, frame, px + lift * light.dx, py + lift * light.dy, { ...style, shadowOnly: true });
    return;
  }
  ctx.save();
  if (enemy.hurt > 0) ctx.globalAlpha = .76 + .24 * Math.abs(Math.sin(time * 37));
  sprite(ctx, frame, px, py - lift, style);
  ctx.restore();
  if (enemy.slow > 0) sparkle(b, x + width * .3, y - width * .54, '#aff5f8', 3);
  if (!boss && enemy.awake && enemy.hp < enemy.maxHp) {
    const barY = y - width * (kind === 'skeleton' ? 1.42 : 1.13) - lift;
    b.rect(x - 9, barY, 18, 2, '#251e28');
    b.rect(x - 9, barY, 18 * enemy.hp / enemy.maxHp, 1.5, '#e99d73');
  }
}


function paintShot(ctx, shot) {
  const ice = shot.kind === 'ice';
  const angle = Math.atan2(shot.vy * GROUND_SCALE_Y, shot.vx);
  ctx.save();
  ctx.translate(shot.x, shot.y - 17);
  ctx.rotate(angle);
  glow(ctx, -3, 0, ice ? 10 : 14, SPELLS[shot.kind].color + '99');
  sprite(ctx, shot.kind, 0, 0, { width: ice ? 27 : 29, anchor: .83, base: .5 });
  ctx.restore();
}

function paintImpact(ctx, effect) {
  const t = effect.age / .42;
  const ice = effect.kind === 'ice-hit', fire = effect.kind === 'fire-hit';
  const color = ice ? '#b9fff7' : fire ? '#ffae52' : '#ffe5ae';
  ctx.save();
  ctx.translate(effect.x, effect.y - 14);
  ctx.globalAlpha = 1 - t;
  glow(ctx, 0, 0, 3 + (1 - t) * 11, color + 'c0');
  ctx.strokeStyle = color;
  ctx.lineWidth = ice ? 1.6 : 1;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8 + hash(i, Math.floor(effect.x)) * .4;
    const r = 3 + t * (8 + hash(i, 2) * 10);
    ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.lineTo(Math.cos(a) * (r + 6 * (1 - t)), Math.sin(a) * (r + 6 * (1 - t)));
  }
  ctx.stroke();
  ctx.restore();
}

function attackTell(ctx, enemy) {
  if (!['windup', 'attack'].includes(enemy.phase)) return;
  const { tellShape, tellRange: range, tellWidth: width, tellAngle: angle, aimX, aimY } = enemy;
  const { attackOriginX: x, attackOriginY: y } = enemy;
  const attack = enemy.phase === 'attack';
  const progress = 1 - enemy.phaseTime / Math.max(.001, enemy.phaseDuration);
  const danger = enemy.kind === 'boss' ? '#ef937a' : '#e6ae78';
  ctx.save();
  ctx.beginPath();
  if (tellShape === 'circle') {
    ctx.arc(enemy.targetX, enemy.targetY, range, 0, TAU);
  } else if (tellShape === 'fan') {
    const direction = Math.atan2(aimY, aimX);
    ctx.moveTo(x, y);
    ctx.arc(x, y, range, direction - angle, direction + angle);
    ctx.closePath();
  } else {
    ctx.moveTo(x - aimY * width, y + aimX * width);
    ctx.lineTo(x + aimX * range - aimY * width, y + aimY * range + aimX * width);
    ctx.lineTo(x + aimX * range + aimY * width, y + aimY * range - aimX * width);
    ctx.lineTo(x + aimY * width, y - aimX * width);
    ctx.closePath();
  }
  ctx.globalAlpha = attack ? .33 : .13 + progress * .1;
  ctx.fillStyle = danger;
  ctx.fill();
  ctx.globalAlpha = attack ? .9 : .65 + progress * .25;
  ctx.strokeStyle = danger;
  ctx.lineWidth = enemy.kind === 'boss' ? 2 : 1;
  if (!attack) ctx.setLineDash([4, 3]);
  ctx.stroke();
  ctx.restore();
}

function wind(b, width, height, time, intensity = 1, cameraX = 0, cameraY = 0) {
  for (let i = 0; i < 54; i++) {
    const depth = i % 6 === 0 ? 1.23 : .84;
    const drift = time * (21 + i % 7 * 10);
    const x = ((hash(i, 4) * width + drift - cameraX * depth) % width + width) % width;
    const y = ((hash(i, 7) * height + drift * .065 - cameraY * depth) % height + height) % height;
    const length = i % 6 === 0 ? 11 : 1 + i % 3;
    b.rect(x, y, length, 1, i % 3 === 0 ? `rgba(247,220,171,${.23 * intensity})` : `rgba(241,183,130,${.22 * intensity})`);
  }
}

function vignette(ctx, width, height, cx, cy, darkness) {
  const shadow = ctx.createRadialGradient(cx, cy, 48, cx, cy, width * .58);
  shadow.addColorStop(0, '#0f101700');
  shadow.addColorStop(.44, `rgba(15,14,24,${darkness * .27})`);
  shadow.addColorStop(1, `rgba(15,14,24,${darkness})`);
  ctx.fillStyle = shadow;
  ctx.fillRect(0, 0, width, height);
}

function locator(b, game, cameraX, cameraY, width, height) {
  const { player, world, mode, flags } = game;
  if (game.scene !== 'desert' || mode !== 'play' || game.opening !== null || game.dialogue) return;
  const goal = world.objects.find((object) => object.type === (flags.met ? 'entrance' : 'npc'));
  if (!goal || Math.hypot(goal.x - player.x, goal.y - player.y) < 52) return;
  const tx = goal.x - cameraX;
  const ty = (goal.y - cameraY) * GROUND_SCALE_Y;
  if (tx >= 18 && tx <= width - 18 && ty >= 48 && ty <= height - 28) {
    sparkle(b, tx, ty - 49 - Math.sin(game.time * 4) * 2, '#f4d0a1', 3);
    return;
  }
  const dx = tx - width / 2;
  const dy = ty - height / 2;
  const fraction = Math.min((width / 2 - 19) / Math.max(1, Math.abs(dx)), (height / 2 - (dy < 0 ? 49 : 28)) / Math.max(1, Math.abs(dy)));
  const x = width / 2 + dx * fraction;
  const y = height / 2 + dy * fraction;
  const angle = Math.atan2(dy, dx);
  b.disc(x, y, 10, 10, '#342635b3');
  b.shape([[x + Math.cos(angle) * 6, y + Math.sin(angle) * 6], [x + Math.cos(angle + 2.45) * 5, y + Math.sin(angle + 2.45) * 5], [x + Math.cos(angle - 2.45) * 5, y + Math.sin(angle - 2.45) * 5]], '#f0d7ae');
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const b = brush(ctx);
  const { width, height } = canvas;
  let desertMap, dungeon;
  let cameraX = 0;
  let cameraY = 0;
  let previousScene;
  let title = false;
  // Keep the original field of view while giving the painted sprites more pixels.
  const resize = () => {
    const scale = Math.min(3, Math.max(1, canvas.clientWidth * devicePixelRatio / width));
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    ctx.imageSmoothingEnabled = true;
  };
  resize();
  new ResizeObserver(resize).observe(canvas);

  return function render(game, dt) {
    const { world, player, time, scene, opening } = game;
    if (game.mode === 'title' || game.mode === 'confirm' || ['controls', 'settings'].includes(game.mode) && game.returnMenu === 'title') {
      ctx.drawImage(cover, 0, 0, width, height);
      wind(b, width, height, time * .3, .45);
      title = true;
      return;
    }
    const desert = scene === 'desert';
    const viewHeight = height / GROUND_SCALE_Y;
    let targetX = player.x - width / 2;
    let targetY = player.y - (height / 2 + 9) / GROUND_SCALE_Y;
    if (desert) {
      targetX = Math.max(0, Math.min(world.width * TILE - width, targetX));
      targetY = Math.max(0, Math.min(world.height * TILE - viewHeight, targetY));
    }
    const snap = game.cameraSnap || previousScene !== scene || title;
    const speed = snap ? 1 : 1 - Math.exp(-Math.max(0, dt || 1 / 60) * 10);
    cameraX += (targetX - cameraX) * speed;
    cameraY += (targetY - cameraY) * speed;
    const left = cameraX;
    const top = cameraY;
    game.cameraSnap = false;
    previousScene = scene;
    title = false;
    b.rect(0, 0, width, height, desert ? '#6d4a50' : SCENE_INK);
    ctx.save();
    ctx.scale(1, GROUND_SCALE_Y);
    ctx.translate(-left, -top);
    const bounds = {
      left: Math.floor(left / TILE) - 1,
      top: Math.floor(top / TILE) - 1,
      right: Math.ceil((left + width) / TILE) + 1,
      bottom: Math.ceil((top + viewHeight) / TILE) + 1,
    };
    const onScreen = entity => entity.x >= left - 175 && entity.x <= left + width + 175 && entity.y >= top - 250 && entity.y <= top + viewHeight + 250;
    const actors = [];
    const objects = game.activeObjects().filter(onScreen);
    const lamps = [];
    if (desert) {
      desertMap ??= desertGround(world);
      ctx.drawImage(desertMap.ground, 0, 0);
      paintTracks(ctx, game.footprints, time);
      for (const rock of desertMap.formations.filter(onScreen)) {
        const { name, x, y, width: w, height: h, flip } = rock;
        const style = { width: w + 5, height: h, flip };
        // A formation has a broad footprint. Its contact shadow nests under the
        // rock skirt, including the sunward edge of neighbouring formations.
        shadow(ctx, x + w * .09, y - h * .11, w * .61, 4 + h * .22, '#3a25358c');
        actors.push([y - 1, () => {
          ctx.save();
          // Open the foreground only as Hamoon passes behind a ridge.
          const across = (w / 2 + 5 - Math.abs(player.x - x)) / 11;
          const behind = Math.min((y - player.y) / 8, (player.y - y + h) / 9);
          ctx.globalAlpha *= 1 - .63 * Math.max(0, Math.min(1, across, behind));
          sprite(ctx, name, x, y + 1, style);
          ctx.restore();
        }]);
      }
    } else {
      dungeon ??= createDungeonArt(world, GROUND_SCALE_Y);
      dungeon.paint(ctx, bounds, actors, player);
      for (const lamp of dungeon.lamps.filter(onScreen)) {
        lamps.push(lamp);
        actors.push([lamp.y + 13, () => wallLamp(ctx, lamp, time)]);
      }
      for (const obj of objects) {
        if (obj.type === 'checkpoint' || obj.type === 'inscription' || obj.landmark === 'kiln') {
          lamps.push({ x: obj.x, y: obj.y - 7, radius: obj.type === 'checkpoint' ? 126 : 78, fire: obj.spell !== 'ice' });
        } else if (obj.landmark === 'cistern' || obj.id === 'hanging-bucket') {
          lamps.push({ x: obj.x, y: obj.y - 3, radius: 102, fire: false });
          actors.push([obj.y + 1, () => shaft(ctx, obj.x - 7, obj.y - 4, time)]);
        }
      }
      for (const shot of game.projectiles) lamps.push({ x: shot.x, y: shot.y - 4, radius: 48, fire: shot.kind === 'fire' });
      ctx.save();
      ctx.clip(dungeon.interior);
      for (const lamp of lamps) lightPool(ctx, lamp, time);
      ctx.restore();
    }
    const lighting = actor => incidentLight(actor.x, actor.y, lamps, desert);
    ctx.save();
    if (!desert) ctx.clip(dungeon.interior);
    for (const obj of objects) {
      const light = lighting(obj);
      paintObject(ctx, b, obj, game, light, true);
      const draw = () => paintObject(ctx, b, obj, game, light);
      if (obj.landmark === 'grate' && obj.id !== 'ash-lift') draw();
      else actors.push([obj.y, () => upright(ctx, obj.y, draw)]);
    }
    const enemies = [...new Set([...game.enemies, game.boss].filter(Boolean))].filter((enemy) => !enemy.dead && onScreen(enemy));
    for (const enemy of enemies) {
      const light = lighting(enemy);
      paintEnemy(ctx, b, enemy, time, light, true);
      actors.push([enemy.y, () => upright(ctx, enemy.y, () => paintEnemy(ctx, b, enemy, time, light))]);
    }
    const playerLight = lighting(player);
    const dead = game.mode === 'dead';
    paintPlayer(ctx, player, time, opening, dead, playerLight, true);
    actors.push([player.y, () => upright(ctx, player.y, () => paintPlayer(ctx, player, time, opening, dead, playerLight))]);
    for (const enemy of enemies) attackTell(ctx, enemy);
    ctx.restore();
    for (const shot of game.projectiles) {
      actors.push([shot.y, () => upright(ctx, shot.y, () => paintShot(ctx, shot))]);
    }
    for (const effect of game.effects) {
      actors.push([effect.y, () => upright(ctx, effect.y, () => paintImpact(ctx, effect))]);
    }
    actors.sort((a, z) => a[0] - z[0]);
    actors.forEach(([, paint]) => paint());
    for (const particle of game.particles) {
      ctx.globalAlpha = Math.min(1, particle.life / particle.maxLife * 1.5);
      sparkleLight(ctx, particle.x, particle.y, particle.size * .85, particle.color);
    }
    ctx.globalAlpha = 1;
    if (game.frost) {
      const frost = game.frost;
      const hand = handPosition(player, 'left');
      const color = SPELLS[frost.spell].color;
      const ratio = Math.min(1, frost.age / .68);
      for (let i = 0; i < 14; i++) {
        const t = ratio - i / 18;
        if (t <= 0) break;
        const xx = frost.x + (hand.x - frost.x) * t;
        const yy = frost.y - 14 + (hand.y - frost.y - 6) * t + Math.sin(i * 1.2) * 2;
        sparkle(b, xx, yy, color, i === 0 ? 3 : 1);
      }
    }
    if (game.victoryTime !== null && game.victoryTime < 2.2 && game.boss) {
      const fade = 1 - game.victoryTime / 2.2;
      ctx.globalAlpha = fade * .4;
      for (let i = 0; i < 20; i++) {
        const angle = hash(i, 10) * TAU;
        b.disc(game.boss.x + Math.cos(angle) * (26 + game.victoryTime * 28), game.boss.y + Math.sin(angle) * (10 + game.victoryTime * 15), 13, 4, '#362c38');
      }
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    vignette(ctx, width, height, player.x - left, (player.y - top) * GROUND_SCALE_Y - 15, desert ? .24 : .54);
    if (desert) {
      const cave = world.objects.find((obj) => obj.type === 'entrance');
      const intensity = Math.min(1, Math.hypot(cave.x - player.x, cave.y - player.y) / 220);
      wind(b, width, height, time, intensity, left, top * GROUND_SCALE_Y);
    }
    locator(b, game, left, top, width, height);
  };
}
