import { TILE } from './world.js';
import { equipped, handPosition, SPELLS, swingOffset, WEAPONS } from './player.js';
import { cover, sand, paintSurface, sprite } from './art.js';

const TAU = Math.PI * 2;
const SCENE_INK = '#18131a';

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
  for (const { name, x, y, width, height, flip } of formations.sort((a, b) => a.y - b.y)) {
    shadow(ctx, x + width * .08, y - 2, width * .51, 6, '#55333142');
    sprite(ctx, name, x, y + 1, { width: width + 5, height, flip });
  }
  return ground;
}

function dungeonTile(ctx, tile, x, y, edge) {
  paintSurface(ctx, tile, x, y, false);
  const px = x * TILE, py = y * TILE;
  const wash = { '#': '#15132299', k: '#491d1938', t: '#19202a57', w: '#1b343d77', c: '#b5a57b22', a: '#512e3852' }[tile];
  if (wash) {
    ctx.fillStyle = wash;
    ctx.fillRect(px, py, TILE, TILE);
  }
  if (tile === '#' && edge) {
    ctx.fillStyle = '#d79d695c';
    ctx.fillRect(px, py + 18, TILE, 1.5);
    ctx.fillStyle = '#110e17b5';
    ctx.fillRect(px, py + 21, TILE, 11);
  }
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

function paintPlayer(ctx, player, time, opening, dead) {
  const { action, x, y } = player;
  const { faceX: dx, faceY: dy } = action || player;
  const dir = facing(dx, dy), flip = dx < -.38;
  const aim = Math.atan2(dy, dx);
  const kind = action?.weapon ?? equipped(player).kind;
  const elapsed = action?.elapsed ?? 0;
  let pose = 'idle', stretch = 1, rotation = 0, lift = 0, thrust = 0;
  if (player.moving) pose = ['stepA', 'idle', 'stepB', 'idle'][Math.floor(player.walk / 3.4) % 4];
  if (action?.kind === 'melee') {
    const windup = elapsed < action.startup;
    const cut = elapsed < action.startup + action.active;
    if (kind === 'sword') pose = windup ? 'windup' : cut ? 'cut' : 'follow';
    else if (kind === 'axe') pose = windup ? 'axeWindup' : cut ? 'axeCut' : 'axeFollow';
    else pose = cut && !windup ? 'reach' : 'brace';
    thrust = windup ? -1.6 : 3.5 * (1 - (elapsed - action.startup) / (action.duration - action.startup));
    if (kind !== 'fist' && !windup && cut) {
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
  const bob = player.moving ? Math.sin(player.walk * .46) * .65 : Math.sin(time * 2.8) * .32;
  const px = x + dx * thrust, py = y + dy * thrust - lift + bob;
  shadow(ctx, x + 1, y + 1, 10.5, 3.7, '#21132465');
  ctx.save();
  ctx.translate(px, py - 17);
  ctx.rotate(rotation);
  if (player.hurt > 0) ctx.globalAlpha = .68 + .32 * Math.abs(Math.cos(time * 44));
  sprite(ctx, dir + '-' + pose, 0, 17, { scale: .425, flip, stretch });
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
    heldTool(ctx, kind, px + sign * 5, py - 16, flip ? 2.05 : 1.09, 14);
  }
}

const objectArt = {
  cistern: ['cistern', 79], kiln: ['kiln', 56], bucket: ['bucket', 32],
  grate: ['grate', 30], steps: ['steps', 37], salt: ['saltRidge', 86],
  'ash-lift': ['bucket', 35], 'sluice-dial': ['sluice', 43],
  entrance: ['fissure', 103], ending: ['carving', 81], checkpoint: ['brazier', 30],
};

function paintObject(ctx, b, obj, game) {
  const { x, y, type } = obj;
  if (type === 'threshold') return;
  const wave = Math.sin(game.time * 2.6 + x);
  let name, width, base = .94, hover = 0;
  if (type === 'item' || type === 'key') {
    name = obj.item || obj.key;
    width = { sword: 26, axe: 26, health: 12, mana: 8, copper: 18, stone: 18 }[name];
    hover = 2 + wave * 1.7;
    sparkle(b, x + width * .5, y - 15 - hover, '#ffdc9b', 1.8);
  } else if (type === 'gate') {
    name = !game.flags.gateOpen || game.flags.arenaLocked ? 'gateShut' : 'gateOpen';
    width = TILE * 3;
  } else if (type === 'npc') {
    name = game.dialogue?.id === 'oldman' && game.dialogue.index === 4 ? 'elderReady' : 'elder';
    width = 43;
  } else if (type === 'inscription') {
    name = obj.spell + 'Tablet';
    width = 32;
    glow(ctx, x, y - 9, 23, SPELLS[obj.spell].color + '59');
  } else {
    [name, width] = objectArt[obj.id] || objectArt[obj.landmark] || objectArt[type];
    if (name === 'saltRidge') base = .8;
    if (type === 'checkpoint') glow(ctx, x, y - 10, 34 + wave * 2, '#ffc37584');
  }
  shadow(ctx, x + 1, y + 1, width * .43, Math.max(2, width * .08), '#291c2650');
  sprite(ctx, name, x, y - hover, { width, base });
  if (type === 'gate' && name === 'gateShut') {
    if (game.flags.copperTurn) glow(ctx, x - 13, y - 34, 8, '#ffb858c4');
    if (game.flags.stoneTurn) glow(ctx, x + 13, y - 34, 8, '#d3ffe2ce');
  }
}

const enemyWidths = { skeleton: 32, snake: 33, bat: 33, spider: 31, rat: 25, scorpion: 34, boss: 75 };

function paintEnemy(ctx, b, enemy, time) {
  const { x, y, kind, phase } = enemy;
  const ready = phase === 'windup' || phase === 'attack';
  const wave = Math.sin(time * (kind === 'bat' ? 17 : 3.8) + enemy.homeX);
  const stride = phase === 'hunt' ? Math.sin(enemy.stride * .24) : 0;
  const lift = kind === 'bat' ? 8 + wave * 2 : kind === 'boss' ? 3 + wave * 2 : Math.abs(stride) * 1.7;
  const width = enemyWidths[kind] * (kind === 'boss' && !enemy.awake ? .62 : 1);
  shadow(ctx, x + 1, y + 1, enemy.radius * 1.15, enemy.radius * .42, '#1f132678');
  ctx.save();
  if (enemy.hurt > 0) ctx.globalAlpha = .72 + .28 * Math.abs(Math.sin(time * 37));
  sprite(ctx, kind + (ready ? 'Ready' : ''), x, y - lift, {
    width, base: .91, flip: enemy.faceX < 0, rotation: stride * .045,
    stretch: kind === 'bat' ? .9 + .16 * wave : 1 + .025 * wave,
  });
  ctx.restore();
  if (enemy.slow > 0) sparkle(b, x + width * .3, y - width * .54, '#aff5f8', 3);
  if (kind !== 'boss' && enemy.awake && enemy.hp < enemy.maxHp) {
    const barY = y - width * (kind === 'skeleton' ? 1.42 : 1.13) - lift;
    b.rect(x - 9, barY, 18, 2, '#251e28');
    b.rect(x - 9, barY, 18 * enemy.hp / enemy.maxHp, 1.5, '#e99d73');
  }
}

function paintShot(ctx, shot) {
  const ice = shot.kind === 'ice';
  const angle = Math.atan2(shot.vy, shot.vx);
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

function wind(b, width, height, time, intensity = 1) {
  for (let i = 0; i < 54; i++) {
    const x = ((hash(i, 4) * width + time * (21 + i % 7 * 10)) % width + width) % width;
    const y = (hash(i, 7) * height + x * .065) % height;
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
  const ty = goal.y - cameraY;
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
  let desertMap;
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
    const targetX = player.x - width / 2;
    const targetY = player.y - height / 2 - 9;
    const snap = game.cameraSnap || previousScene !== scene || title;
    const speed = snap ? 1 : 1 - Math.exp(-Math.max(0, dt || 1 / 60) * 10);
    cameraX += (targetX - cameraX) * speed;
    cameraY += (targetY - cameraY) * speed;
    const left = Math.round(cameraX);
    const top = Math.round(cameraY);
    game.cameraSnap = false;
    previousScene = scene;
    title = false;
    b.rect(0, 0, width, height, desert ? '#6d4a50' : SCENE_INK);
    ctx.save();
    ctx.translate(-left, -top);
    const bounds = {
      left: Math.floor(left / TILE) - 1,
      top: Math.floor(top / TILE) - 1,
      right: Math.ceil((left + width) / TILE) + 1,
      bottom: Math.ceil((top + height) / TILE) + 1,
    };
    if (desert) {
      desertMap ??= desertGround(world);
      ctx.drawImage(desertMap, 0, 0);
    } else {
      for (let y = bounds.top; y <= bounds.bottom; y++) {
        for (let x = bounds.left; x <= bounds.right; x++) {
          const tile = world.tiles[y]?.[x];
          if (tile && tile !== ' ') dungeonTile(ctx, tile, x, y, world.tiles[y + 1]?.[x] !== '#');
        }
      }
    }
    const onScreen = (entity) => entity.x >= left - 140 && entity.x <= left + width + 140 && entity.y >= top - 140 && entity.y <= top + height + 140;
    const actors = game.activeObjects().filter(onScreen).map((obj) => [obj.y, () => paintObject(ctx, b, obj, game)]);
    const enemies = [...new Set([...game.enemies, game.boss].filter(Boolean))].filter((enemy) => !enemy.dead && onScreen(enemy));
    for (const enemy of enemies) {
      attackTell(ctx, enemy);
      actors.push([enemy.y, () => paintEnemy(ctx, b, enemy, time)]);
    }
    actors.push([player.y, () => paintPlayer(ctx, player, time, opening, game.mode === 'dead')]);
    actors.sort((a, z) => a[0] - z[0]);
    actors.forEach(([, paint]) => paint());
    game.projectiles.forEach((shot) => paintShot(ctx, shot));
    for (const effect of game.effects) paintImpact(ctx, effect);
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
    vignette(ctx, width, height, player.x - left, player.y - top - 15, desert ? .24 : .54);
    if (desert) {
      const cave = world.objects.find((obj) => obj.type === 'entrance');
      const intensity = Math.min(1, Math.hypot(cave.x - player.x, cave.y - player.y) / 220);
      wind(b, width, height, time, intensity);
    }
    locator(b, game, left, top, width, height);
  };
}
