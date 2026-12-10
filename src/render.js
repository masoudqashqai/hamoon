import { TILE } from './world.js';
import { equipped, handPosition, SPELLS, WEAPONS } from './player.js';

const TAU = Math.PI * 2;
const FLOOR = {
  '.': ['#554a48', '#514643', '#514644', '#5a4f49'],
  c: ['#676056', '#615b53', '#695f53', '#635a51'],
  k: ['#55423c', '#584741', '#5b4640', '#4b3b38'],
  w: ['#424d4d', '#444f50', '#485452', '#3d494b'],
  t: ['#4c5450', '#515752', '#4e5752', '#484f4b'],
  a: ['#635451', '#5f514e', '#665652', '#6b5b54'],
};
const DESERT = ['#b88359', '#b8845b', '#bc895e', '#b48157'];
const SALT = ['#c2a680', '#c0a37c', '#bfa17a', '#c3a680'];
const SCENE_INK = '#16131b';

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
  const line = (x, y, x2, y2, ink, width = 1) => {
    x = Math.round(x);
    y = Math.round(y);
    x2 = Math.round(x2);
    y2 = Math.round(y2);
    const dx = Math.abs(x2 - x);
    const dy = -Math.abs(y2 - y);
    let error = dx + dy;
    const sx = Math.sign(x2 - x);
    const sy = Math.sign(y2 - y);
    while (true) {
      rect(x, y, width, width, ink);
      if (x === x2 && y === y2) break;
      const step = error * 2;
      if (step >= dy) { error += dy; x += sx; }
      if (step <= dx) { error += dx; y += sy; }
    }
  };
  const disc = (x, y, rx, ry, ink) => {
    const points = Array.from({ length: 12 }, (_, i) => [
      x + Math.cos(i * TAU / 12) * rx, y + Math.sin(i * TAU / 12) * ry,
    ]);
    shape(points, ink);
  };
  return { rect, shape, line, disc };
}

function floorTile(b, tile, tx, ty, desert) {
  const { rect, line, shape } = b;
  const x = tx * TILE;
  const y = ty * TILE;
  const color = (desert ? tile === 's' ? SALT : DESERT : FLOOR[tile] || FLOOR['.'])[Math.floor(hash(tx, ty) * 4)];
  rect(x, y, TILE, TILE, color);
  if (desert) {
    const salt = tile === 's';
    const colors = salt ? ['#d7ba92', '#ae8d6a', '#b89874'] : ['#d19869', '#a9714e', '#be8c60'];
    for (let i = 0; i < 7; i++) {
      const px = x + Math.floor(hash(tx, ty, i * 3) * 28);
      const py = y + Math.floor(hash(tx, ty, i * 3 + 1) * 31);
      rect(px, py, 1 + Math.floor(hash(tx, ty, i * 3 + 2) * (salt ? 4 : 7)), 1, colors[i % 3]);
    }
    if (salt) {
      const jointX = x + 8 + Math.floor(hash(tx, ty, 41) * 15);
      const jointY = y + 6 + Math.floor(hash(tx, ty, 26) * 19);
      const high = 6 + Math.floor(hash(tx, ty - 1, 21) * 18);
      const low = 6 + Math.floor(hash(tx, ty, 21) * 18);
      const left = 4 + Math.floor(hash(tx - 1, ty, 34) * 22);
      const right = 4 + Math.floor(hash(tx, ty, 34) * 22);
      const crease = ['#aa8969', '#ae8e6e', '#b49574'][Math.floor(hash(tx, ty, 3) * 3)];
      const tip = hash(tx, ty, 19) > .42 ? high : low;
      const edgeY = hash(tx, ty, 19) > .42 ? y : y + 31;
      line(x, y + left, jointX, jointY, crease);
      line(jointX, jointY, x + 31, y + right, crease);
      line(jointX, jointY, x + tip, edgeY, crease);
      if (hash(tx, ty, 16) > .58) line(jointX + 1, jointY + 1, x + right, y + 28, '#d3b792');
    } else if (hash(tx, ty, 18) > .84) {
      shape([[x + 3, y + 25], [x + 11, y + 19], [x + 17, y + 18], [x + 24, y + 16], [x + 22, y + 19], [x + 10, y + 25]], '#c89264');
    }
    return;
  }
  const crease = { k: '#3e3331', w: '#303c3f', a: '#493d3d', c: '#4c463f' }[tile] || '#433a3a';
  const veinY = y + 7 + Math.floor(hash(tx, ty, 43) * 13);
  if (hash(tx, ty, 55) > .33) {
    shape([[x, veinY + 2], [x + 9, veinY], [x + 21, veinY + 3], [x + 31, veinY - 1], [x + 29, veinY + 5], [x + 14, veinY + 8], [x + 4, veinY + 6]], '#cbad8a10');
  }
  for (let i = 0; i < 3; i++) {
    const px = x + 2 + Math.floor(hash(tx, ty, i * 2 + 5) * 23);
    const py = y + 2 + Math.floor(hash(tx, ty, i * 2 + 6) * 27);
    rect(px, py, i + 2, 1, crease);
    rect(px + 1, py + 1, i + 2, 1, '#ffffff0d');
  }
  if (tile === 't') {
    rect(x, y + 15, TILE, 1, '#283d3b');
    rect(x + 16, y, 1, TILE, '#283d3b');
    if (hash(tx, ty, 13) > .25) {
      rect(x + 7, y + 7, 5, 5, '#567c75');
      rect(x + 8, y + 8, 2, 2, '#8aaca0');
      rect(x + 23, y + 23, 3, 3, '#52736d');
    }
  } else if (tile === 'w') {
    line(x, y + 22, x + TILE - 1, y + 22, '#303f43');
    line(x + 1, y + 24, x + 20, y + 24, '#74807b');
    rect(x + 5, y + 12, 4, 1, '#8b8c76');
  } else if (tile === 'a') {
    line(x + 1, y + 17, x + 30, y + 17, crease);
    line(x + (ty % 2 ? 6 : 21), y + 18, x + (ty % 2 ? 9 : 20), y + 31, crease);
  } else if (hash(tx, ty, 17) > .74) {
    line(x + 2, y + 3, x + 13, y + 8, crease);
    line(x + 13, y + 8, x + 11, y + 17, crease);
  }
}

function rockTile(b, world, tx, ty, desert) {
  const { rect, line, shape } = b;
  const x = tx * TILE;
  const y = ty * TILE;
  const south = world.tiles[ty + 1]?.[tx];
  const north = world.tiles[ty - 1]?.[tx];
  const edge = south && south !== '#' && south !== ' ';
  const variant = Math.floor(hash(tx, ty, 8) * 3);
  if (desert) {
    rect(x, y, 32, 32, ['#684651', '#6b474f', '#694850'][variant]);
    if (north !== '#') rect(x, y, 32, 2, '#a47260');
    shape([[x, y + 8], [x + 12, y + 6], [x + 19, y + 4], [x + 32, y + 4], [x + 32, y + 9], [x + 15, y + 12], [x, y + 13]], '#8a5b56');
    line(x, y + 19, x + 31, y + 13, '#815750', 2);
    rect(x + 5, y + 22, 18, 1, '#946358');
    if (edge) {
      shape([[x, y + 20], [x + 18, y + 17], [x + 32, y + 20], [x + 32, y + 31], [x + 25, y + 38], [x + 14, y + 37], [x + 4, y + 34], [x, y + 35]], '#513945');
      rect(x + 4, y + 23, 17, 2, '#815652');
      rect(x + 17, y + 28, 12, 1, '#6d4a4b');
      rect(x + 1, y + 30, 8, 2, '#996656');
    }
    return;
  }
  const nearby = south !== '#' && south !== ' ' ? south : world.tiles[ty]?.[tx - 1] || '#';
  const tint = nearby === 'w' ? '#3d4748' : nearby === 'k' ? '#47352f' : '#403939';
  rect(x, y, 32, 32, '#201d24');
  rect(x + 1, y + 1, 31, 31, tint);
  rect(x + 1, y + 1, 30, 2, '#ffffff12');
  rect(x, y + 9, 32, 1, '#282429');
  rect(x + (variant * 7 + 4), y + 3, 1, 6, '#282429');
  rect(x, y + 19, 32, 1, '#282429');
  rect(x + (variant * 4 + 8), y + 10, 1, 9, '#282429');
  rect(x + 4, y + 21, 20, 1, '#8c7c752d');
  if (edge) {
    rect(x, y + 23, 32, 8, '#221f26');
    rect(x, y + 31, 32, 2, '#13121b');
    if (variant === 2) {
      shape([[x + 4, y + 13], [x + 15, y + 11], [x + 20, y + 13], [x + 17, y + 19], [x + 6, y + 20]], '#6c605452');
      rect(x + 13, y + 26, 4, 3, '#51736d');
    }
  }
}

function paintDesertShadows(b, world, bounds) {
  const { shape } = b;
  for (let ty = bounds.top - 2; ty <= bounds.bottom; ty++) {
    for (let tx = bounds.left - 2; tx <= bounds.right; tx++) {
      if (world.tiles[ty]?.[tx] !== '#' || world.tiles[ty + 1]?.[tx] === '#') continue;
      const x = tx * TILE;
      const y = (ty + 1) * TILE;
      shape([[x, y - 4], [x + 33, y - 4], [x + 55, y + 23], [x + 49, y + 31], [x + 19, y + 14]], '#43293732');
    }
  }
}

function sparkle(b, x, y, ink, size = 3) {
  b.shape([[x, y - size], [x + size, y], [x, y + size], [x - size, y]], ink);
}

function paintPlayer(b, player, time, opening, dead = false) {
  const { rect, shape, line, disc } = b;
  const { x, y } = player;
  const action = player.action;
  const dx = action?.faceX ?? player.faceX;
  const dy = action?.faceY ?? player.faceY;
  const side = Math.abs(dx) > .5 ? Math.sign(dx) : !player.moving && dy < -.6 ? 1 : 0;
  const back = dy < -.6;
  const walking = player.moving && !dead;
  const stride = walking ? Math.round(Math.sin(player.walk * 1.04) * 3) : 0;
  const dodge = action?.kind === 'dodge';
  const rolling = dodge && action.elapsed < action.active;
  const crouch = dodge && !rolling ? 4 : opening !== null && opening < 1.06 ? 8 : 0;
  const shake = player.hurt ? Math.round(Math.sin(time * 90)) : 0;
  const px = x + shake + (rolling ? dx * 5 : 0);
  const py = y + crouch + (walking ? Math.abs(stride) % 2 : 0);
  disc(x + 2, y + 2, 13, 5, '#14121b81');
  if (dead || opening !== null && opening < .54) {
    shape([[x - 15, y + 1], [x - 11, y - 5], [x + 7, y - 7], [x + 13, y - 2], [x + 12, y + 4], [x - 10, y + 6]], '#2d333b');
    rect(x - 15, y - 1, 10, 4, '#32252e');
    rect(x - 2, y - 6, 5, 8, '#9d6349');
    rect(x + 4, y - 9, 9, 10, '#30262e');
    rect(x + 8, y - 7, 7, 8, '#ddd4b7');
    rect(x + 12, y - 5, 2, 2, '#463331');
    return;
  }
  if (rolling) {
    for (let i = 1; i <= 3; i++) {
      disc(x - dx * (8 + 5 * i), y - dy * (8 + 5 * i) - 3, 9 - i, 5, '#d8b38134');
    }
    shape([[px - 10, y], [px - 8, y - 10], [px + 3, y - 12], [px + 10, y - 6], [px + 8, y + 2], [px - 2, y + 4]], '#36434a');
    rect(px + dx * 5 - 3, y + dy * 3 - 10, 7, 7, '#c5b287');
    return;
  }
  rect(px - 6 + stride, py - 7, 4, 8, '#29282f');
  rect(px + 2 - stride, py - 7, 4, 8, '#362e32');
  rect(px - 7 + stride, py - 1, 6, 3, '#564337');
  rect(px + 1 - stride, py - 1, 6, 3, '#69513e');
  const tail = Math.round(Math.sin(time * 7) * 2) - side * 4;
  shape([[px - 4, py - 16], [px - 12 + tail, py - 15], [px - 15 + tail, py - 10], [px - 9 + tail, py - 11], [px + 1, py - 12]], '#956345');
  rect(px - 9, py - 17, 18, 5, '#27343e');
  shape([[px - 7, py - 19], [px + 5, py - 19], [px + 8, py - 12], [px + 5, py - 6], [px - 7, py - 6], [px - 9, py - 11]], '#435761');
  rect(px - 6, py - 15, 3, 6, '#6e7774');
  rect(px + 2, py - 15, 4, 8, '#34454f');
  rect(px - 7, py - 8, 14, 2, '#977759');
  rect(px - 1, py - 8, 3, 2, '#d8b685');
  rect(px - 7, py - 20, 14, 4, '#b17855');
  rect(px - 6, py - 17, 8, 1, '#704637');
  const head = px + side * 2;
  shape([[head - 7, py - 24], [head - 5, py - 29], [head + 2, py - 30], [head + 7, py - 26], [head + 7, py - 21], [head + 4, py - 18], [head - 5, py - 19], [head - 8, py - 22]], '#29232c');
  rect(head - 5, py - 28, 8, 2, '#413137');
  if (!back || side) {
    const front = head + side * 2;
    shape([[front - 5, py - 25], [front + 4, py - 25], [front + 6, py - 22], [front + 3, py - 18], [front - 3, py - 18], [front - 6, py - 21]], '#d9cdb0');
    rect(front + 1, py - 24, 3, 2, '#f4e3bf');
    rect(front - 3, py - 22, 2, 1, '#4d3a38');
    rect(front + 2, py - 22, 2, 1, '#312a2c');
    rect(front + 3, py - 20, 2, 1, '#8e6e5c');
    rect(front + 4, py - 19, 2, 1, '#39303a');
  } else {
    rect(head - 6, py - 24, 2, 5, '#696456');
    rect(head + 4, py - 25, 2, 5, '#ad9d7f');
  }
  if (player.hurt) rect(px - 7, py - 13, 13, 2, '#da6857');
  if (opening !== null && opening > 1.0) {
    line(px - 8, py - 13, head - 4, py - 21, '#54403b', 2);
    rect(head - 5, py - 23, 3, 3, '#ba8b64');
  }
}

function paintWeapon(b, player, time) {
  const { rect, shape, line, disc } = b;
  const action = player.action;
  const kind = action?.weapon || equipped(player).kind;
  const right = handPosition(player, 'right', action || player);
  const left = handPosition(player, 'left', action || player);
  const direction = Math.atan2(action?.faceY ?? player.faceY, action?.faceX ?? player.faceX);
  if (action?.kind === 'dodge') return;
  if (action?.kind === 'melee') {
    const data = WEAPONS[kind];
    const progress = Math.max(0, Math.min(1, (action.elapsed - action.startup) / action.active));
    const angle = direction - data.arc / 2 + data.arc * progress;
    const length = kind === 'axe' ? 23 : kind === 'sword' ? 22 : 10;
    const ex = right.x + Math.cos(angle) * length;
    const ey = right.y + Math.sin(angle) * length;
    rect(right.x - 2, right.y - 2, 4, 4, '#c39370');
    line(right.x, right.y, ex, ey, kind === 'sword' ? '#d9d3be' : '#9a7957', 2);
    if (kind === 'axe') {
      const px = Math.cos(angle + Math.PI / 2) * 6;
      const py = Math.sin(angle + Math.PI / 2) * 6;
      shape([[ex + px, ey + py], [ex - px, ey - py], [ex - px - Math.cos(angle) * 4, ey - py - Math.sin(angle) * 4], [ex + px * .55, ey + py * .55]], '#c2a18c');
    }
    if (progress > .04 && progress < 1) {
      const radius = data.reach - 2;
      for (let i = 0; i < 9; i++) {
        const tail = angle - .9 * i / 9;
        const offset = radius - Math.floor(i / 3);
        rect(player.x + Math.cos(tail) * offset, player.y + Math.sin(tail) * offset, 4 - Math.floor(i / 3), 2, ['#e5d6b3', '#c3a179', '#aa7b51'][Math.floor(i / 3)]);
      }
    }
  } else if (action?.kind === 'cast') {
    const spell = SPELLS[action.spell];
    line(player.x - 2, player.y - 11, left.x, left.y, '#7d777a', 2);
    disc(left.x, left.y, 6, 4, action.spell === 'ice' ? '#66d5db40' : '#ff703a55');
    sparkle(b, left.x, left.y, spell.color, 3 + Math.floor(Math.sin(time * 25) + 1));
  } else if (action?.kind === 'flask') {
    rect(player.x + 3, player.y - 20, 4, 5, action.flask === 'health' ? '#d98567' : '#91c5c6');
    rect(player.x + 4, player.y - 22, 2, 2, '#d0af8a');
  } else if (kind !== 'fist') {
    const x = player.x - 9 + (player.faceX < 0 ? 16 : 0);
    line(x, player.y - 7, x + (player.faceX < 0 ? 3 : -3), player.y - 15, '#b8a78d', 1);
    rect(x - 1, player.y - 8, 3, 1, '#e1c49c');
  }
}

function paintObject(b, object, game) {
  const { rect, shape, line, disc } = b;
  const { x, y, type, landmark } = object;
  const time = game.time;
  const pulse = Math.sin(time * 4 + x);
  if (type === 'npc') {
    shape([[x - 15, y + 2], [x + 7, y - 2], [x + 26, y + 17], [x + 11, y + 21]], '#61404a6e');
    shape([[x - 10, y - 19], [x - 4, y - 25], [x + 5, y - 22], [x + 9, y - 14], [x + 15, y + 1], [x + 12, y + 5], [x - 16, y + 5], [x - 19, y + 1]], '#cdbca7');
    shape([[x - 8, y - 19], [x - 3, y - 25], [x + 3, y - 21], [x - 2, y - 13], [x - 3, y + 3], [x - 15, y + 2]], '#ede1c5');
    rect(x - 5, y - 30, 11, 12, '#a68a76');
    rect(x - 6, y - 31, 12, 4, '#dfcfad');
    rect(x - 4, y - 26, 11, 2, '#776151');
    rect(x - 3, y - 22, 9, 4, '#e8d9bb');
    rect(x + 1, y - 18, 5, 5, '#d6c6a9');
    line(x + 14, y - 17, x + 17, y + 9, '#654b42', 2);
    rect(x + 8, y - 7, 5, 3, '#ae8c70');
    if (game.dialogue?.id === 'oldman' && game.dialogue.index === 4) {
      shape([[x + 5, y - 16], [x + 12, y - 20], [x + 24, y - 33], [x + 28, y - 29], [x + 15, y - 14], [x + 8, y - 10]], '#e4d7b9');
      line(x + 25, y - 32, x + 32, y - 38, '#b79778', 2);
      rect(x + 32, y - 39, 3, 2, '#c6a584');
    }
    return;
  }
  if (type === 'entrance') {
    shape([[x - 32, y + 10], [x - 27, y - 19], [x - 18, y - 37], [x - 7, y - 55], [x + 16, y - 52], [x + 31, y - 28], [x + 37, y + 8]], '#735253');
    shape([[x - 25, y + 10], [x - 20, y - 22], [x - 8, y - 44], [x + 10, y - 43], [x + 22, y - 22], [x + 25, y + 10]], '#261f2b');
    shape([[x - 19, y + 9], [x - 13, y - 22], [x - 4, y - 35], [x + 7, y - 35], [x + 16, y - 19], [x + 20, y + 9]], '#17151f');
    rect(x - 14, y + 2, 29, 2, '#52414b');
    rect(x - 19, y + 7, 39, 2, '#624b4f');
    rect(x - 28, y - 24, 6, 12, '#b27d64');
    rect(x + 20, y - 30, 3, 5, '#a16e5b');
    return;
  }
  if (type === 'gate') {
    const shut = !game.flags.gateOpen || game.flags.arenaLocked;
    for (const sign of [-1, 1]) {
      rect(x + sign * 44 - 5, y - 20, 10, 29, '#27232b');
      rect(x + sign * 44 - 4, y - 21, 6, 25, '#6d5952');
      rect(x + sign * 44 - 4, y - 17, 5, 1, '#a68068');
    }
    if (!shut) return;
    rect(x - 42, y - 23, 84, 31, '#28252c');
    rect(x - 40, y - 22, 80, 27, '#59514f');
    rect(x - 38, y - 19, 76, 2, '#9d806a');
    rect(x - 38, y + 1, 76, 2, '#34313b');
    rect(x - 1, y - 22, 2, 27, '#211e28');
    disc(x - 14, y - 8, 8, 6, '#2e2527');
    disc(x - 14, y - 8, 6, 4, game.flags.copperTurn ? '#ebaf78' : '#9a6249');
    shape([[x + 14, y - 15], [x + 22, y - 8], [x + 14, y - 1], [x + 6, y - 8]], '#302f37');
    sparkle(b, x + 14, y - 8, game.flags.stoneTurn ? '#e2dfb6' : '#a2aaa0', 5);
    return;
  }
  if (type === 'checkpoint') {
    disc(x, y + 6, 48, 28, '#d9933e12');
    disc(x, y + 6, 36, 20, '#d9933e1a');
    disc(x, y + 6, 25, 14, '#d9933e1a');
    disc(x, y, 16, 8, '#312d2f');
    disc(x, y - 2, 13, 6, '#87766a');
    disc(x, y - 4, 10, 4, '#433238');
    rect(x - 9, y - 3, 18, 2, '#be9d6c');
    const lick = Math.round(pulse);
    shape([[x - 5, y - 4], [x - 3, y - 11], [x + 1, y - 15 - lick], [x + 3, y - 9], [x + 6, y - 4]], '#e28d50');
    rect(x - 2, y - 9, 5, 4, '#f4cd8a');
    rect(x + lick * 4, y - 18, 1, 2, '#e0ab72');
    return;
  }
  if (type === 'inscription') {
    const fire = object.spell === 'fire';
    const glow = fire ? '#e99761' : '#8dc9c6';
    disc(x, y + 3, 16, 5, '#211e27');
    shape([[x - 14, y + 3], [x - 11, y - 17], [x - 4, y - 23], [x + 11, y - 20], [x + 15, y + 3]], '#786659');
    rect(x - 9, y - 17, 18, 15, fire ? '#4a3837' : '#38494b');
    rect(x - 7, y - 15, 11, 1, glow);
    rect(x - 4, y - 11, 10, 1, glow);
    rect(x - 8, y - 7, 15, 1, glow);
    sparkle(b, x + 10, y - 18 - pulse * 2, glow, 2);
    return;
  }
  if (type === 'item' || type === 'key') {
    const hover = Math.round(Math.sin(time * 3 + x) * 2);
    disc(x, y + 3, 9, 4, '#221f29b0');
    if (type === 'key') {
      const copper = object.key === 'copper';
      const ink = copper ? '#eab075' : '#dadcca';
      if (copper) {
        disc(x - 4, y - 5 + hover, 5, 4, ink);
        disc(x - 4, y - 5 + hover, 2, 2, '#413138');
      } else {
        sparkle(b, x - 4, y - 5 + hover, ink, 5);
        sparkle(b, x - 4, y - 5 + hover, '#516368', 2);
      }
      rect(x, y - 5 + hover, 8, 2, ink);
      rect(x + 5, y - 4 + hover, 2, 4, ink);
      sparkle(b, x + 9, y - 11, '#f6dab7', 1);
    } else if (object.item === 'health' || object.item === 'mana') {
      const ink = object.item === 'health' ? '#d98669' : '#8bc6ce';
      rect(x - 1, y - 10 + hover, 3, 3, '#c0a789');
      rect(x - 3, y - 7 + hover, 7, 8, ink);
      rect(x - 2, y - 5 + hover, 2, 3, '#f4dfbb');
      rect(x - 2, y + hover, 5, 2, '#49363c');
    } else {
      line(x - 7, y + 2 + hover, x + 7, y - 9 + hover, '#e0c3a0', 2);
      rect(x - 6, y - 2 + hover, 7, 2, '#8e734e');
      if (object.item === 'axe') shape([[x + 3, y - 12 + hover], [x + 12, y - 7 + hover], [x + 8, y - 2 + hover], [x + 3, y - 5 + hover]], '#a7b3ae');
    }
    return;
  }
  if (type === 'ending') {
    shape([[x - 42, y + 8], [x - 41, y - 35], [x + 37, y - 36], [x + 43, y + 8]], '#4b4042');
    rect(x - 35, y - 28, 72, 31, '#736058');
    line(x - 4, y - 29, x - 9, y - 10, '#302631', 2);
    line(x - 9, y - 10, x - 3, y + 2, '#302631', 2);
    disc(x + 17, y - 20, 5, 5, '#ad8d72');
    line(x + 16, y - 15, x + 17, y - 4, '#aa886d', 3);
    line(x + 16, y - 13, x + 3, y - 14, '#aa886d', 2);
    line(x + 16, y - 5, x + 11, y + 1, '#aa886d', 2);
    line(x + 18, y - 5, x + 22, y + 1, '#aa886d', 2);
    disc(x - 2, y - 15, 4, 5, '#d4b28b');
    sparkle(b, x + 7, y - 14, '#e4ad76', 2);
    return;
  }
  if (object.id === 'ash-lift') {
    disc(x, y, 16, 8, '#312a2e');
    rect(x - 11, y - 27, 3, 29, '#887365');
    rect(x + 8, y - 27, 3, 29, '#887365');
    rect(x - 11, y - 27, 22, 3, '#ad9076');
    rect(x - 1, y - 24, 2, 17, '#988477');
    rect(x - 7, y - 8, 15, 7, '#6d4d43');
    rect(x - 8, y - 3, 16, 2, '#c28a67');
  } else if (object.id === 'sluice-dial') {
    disc(x, y, 13, 7, '#262a30');
    rect(x - 5, y - 18, 12, 19, '#6c766c');
    disc(x, y - 21, 12, 8, '#8a8d75');
    disc(x, y - 21, 9, 6, '#536d69');
    line(x - 8, y - 21, x + 7, y - 20, '#a0a58a');
    line(x, y - 26, x, y - 15, '#a0a58a');
    sparkle(b, x, y - 21, '#d6c5a1', 2);
  } else if (landmark === 'cistern') {
    disc(x, y, 44, 30, '#6c655f');
    disc(x, y + 2, 37, 24, '#302b32');
    disc(x, y + 3, 31, 19, '#242329');
    disc(x - 2, y - 2, 25, 12, '#352f35');
    rect(x - 34, y + 12, 18, 2, '#8c7c68');
    rect(x + 19, y - 13, 10, 3, '#687e73');
    rect(x + 28, y - 8, 9, 3, '#687e73');
    for (let n = 0; n < 11; n++) {
      const angle = n * TAU / 11;
      const rx = x + Math.cos(angle) * 39;
      const ry = y + Math.sin(angle) * 25;
      rect(rx - 2, ry - 1, 5, 2, n % 3 ? '#8e8170' : '#729087');
      rect(rx + 1, ry + 2, 1, 2, '#393338');
    }
  } else if (landmark === 'kiln') {
    shape([[x - 25, y + 4], [x - 22, y - 22], [x - 10, y - 34], [x + 11, y - 33], [x + 23, y - 20], [x + 26, y + 5]], '#725449');
    shape([[x - 17, y + 4], [x - 14, y - 15], [x - 7, y - 24], [x + 8, y - 24], [x + 15, y - 13], [x + 17, y + 4]], '#201e23');
    line(x + 1, y - 33, x + 4, y - 22, '#32272c', 2);
    rect(x - 11, y, 19, 4, '#a26c53');
  } else if (landmark === 'bucket') {
    rect(x - 1, y - 32, 2, 21, '#9e886e');
    shape([[x - 6, y - 13], [x + 6, y - 13], [x + 4, y - 3], [x - 4, y - 3]], '#886349');
    rect(x - 5, y - 12, 10, 2, '#b6a78b');
    disc(x, y + 3, 8, 3, '#262a30');
  } else if (landmark === 'steps' || landmark === 'grate') {
    disc(x, y, 14, 8, '#302a30');
    for (let i = 0; i < 4; i++) {
      if (landmark === 'grate') rect(x - 8 + i * 5, y - 5, 2, 10, '#887a68');
      else rect(x - 11 + i, y - 6 + i * 4, 22 - i * 2, 2, '#8c8473');
    }
  } else if (landmark === 'salt') {
    shape([[x - 45, y + 3], [x - 34, y - 10], [x - 17, y - 17], [x + 12, y - 11], [x + 44, y - 17], [x + 45, y + 2], [x + 18, y + 8], [x - 17, y + 7]], '#d8ba91');
    line(x - 34, y - 7, x + 17, y - 6, '#eed1a3', 2);
    line(x - 25, y + 2, x + 32, y - 2, '#a88165', 2);
  }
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

function paintBoss(b, enemy, time) {
  const { rect, shape, disc, line } = b;
  const { x, y, phase } = enemy;
  const awake = enemy.awake;
  const charge = phase === 'windup' || phase === 'attack';
  const exposed = phase === 'recover';
  disc(x, y + 2, 34, 13, '#241d27a6');
  const bend = Math.round(Math.sin(time * 2.7) * 4);
  const base = y - 6;
  const top = base - (awake ? 66 : 30);
  shape([[x - 28, base + 9], [x - 18, base - 4], [x - 15, top + 39], [x - 21 + bend, top + 17], [x - 8 + bend, top + 3], [x + 5 + bend, top], [x + 21 + bend, top + 14], [x + 17, top + 38], [x + 31, base + 7], [x + 18, base + 9], [x + 5, base + 5]], '#211d28');
  shape([[x - 24, base + 5], [x - 15, base - 12], [x - 13, top + 21], [x - 19 + bend, top + 15], [x - 8 + bend, top + 5], [x - 16 + bend, top + 19], [x - 2, top + 39], [x - 4, base - 8], [x - 14, base + 6]], '#544050');
  shape([[x + 7 + bend, top + 4], [x + 20 + bend, top + 14], [x + 16, top + 39], [x + 26, base + 5], [x + 13, base + 3], [x + 11, top + 36], [x + 16, top + 17]], '#6f4f59');
  disc(x + bend, top + 25, 12, 15, '#15131d');
  const split = charge ? 1 : exposed ? 6 : 4;
  const faceY = top + 20;
  const clay = charge ? '#e1a184' : exposed ? '#d4a08a' : '#a67b71';
  shape([[x + bend - 9 - split, faceY - 5], [x + bend - 4 - split, faceY - 8], [x + bend - split, faceY - 6], [x + bend - split, faceY + 1], [x + bend - 7 - split, faceY + 1]], clay);
  shape([[x + bend + split, faceY - 6], [x + bend + 8 + split, faceY - 7], [x + bend + 12 + split, faceY - 3], [x + bend + 8 + split, faceY + 2], [x + bend + split, faceY + 1]], clay);
  shape([[x + bend - 6, faceY + 3 + split], [x + bend + 7, faceY + 2 + split], [x + bend + 4, faceY + 11 + split], [x + bend - 3, faceY + 10 + split]], clay);
  const expression = enemy.attackKind;
  line(x + bend - 7, faceY - 3, x + bend - 3, faceY + (expression === 'rush' ? -1 : -4), '#331f28');
  line(x + bend + 4, faceY + (expression === 'rush' ? -1 : -4), x + bend + 8, faceY - 3, '#331f28');
  rect(x + bend - (expression === 'sweep' ? 4 : 2), faceY + split + 6, expression === 'sweep' ? 7 : 4, expression === 'slam' ? 4 : 2, '#45272e');
  if (exposed) {
    disc(x + 1, top + 47, 10, 9, '#88574f');
    sparkle(b, x + 1, top + 46, '#e5b195', 6);
  }
  for (let i = 0; i < 15; i++) {
    const age = (time * (.38 + i * .006) + hash(i, 8)) % 1;
    const sx = x + Math.sin(i * 2.8 + time * 2) * (16 + age * 16);
    const sy = y - age * (awake ? 63 : 27);
    rect(sx, sy, 2 + i % 4, 2 + i % 2, ['#251c27', '#352737', '#684751'][i % 3]);
  }
  if (enemy.slow > 0) {
    sparkle(b, x - 16, top + 34, '#8fd3cf', 3);
    sparkle(b, x + 17, top + 44, '#8fd3cf', 2);
  }
}

function paintEnemy(b, enemy, time) {
  if (enemy.dead) return;
  if (enemy.kind === 'boss') { paintBoss(b, enemy, time); return; }
  const { rect, shape, line, disc } = b;
  const { x, y, faceX, faceY, phase, kind } = enemy;
  const forward = faceX > .15 ? 1 : -1;
  const wind = phase === 'windup';
  const stride = Math.round(Math.sin(enemy.stride * .28) * 2);
  const tint = enemy.hurt > 0 ? '#e3b2a1' : enemy.stats.color;
  disc(x + 1, y + 2, enemy.radius + 3, 5, '#191722a6');
  if (kind === 'skeleton') {
    rect(x - 5, y - 9, 3, 10 + stride, tint);
    rect(x + 2, y - 9, 3, 10 - stride, tint);
    rect(x - 2, y - 21, 4, 13, tint);
    rect(x - 7, y - 17, 14, 2, '#776a62');
    rect(x - 6, y - 15, 12, 2, tint);
    rect(x - 5, y - 11, 10, 2, tint);
    shape([[x - 6, y - 23], [x - 3, y - 27], [x + 5, y - 27], [x + 8, y - 23], [x + 7, y - 18], [x - 4, y - 18]], tint);
    rect(x - 3, y - 23, 3, 2, '#40333a');
    rect(x + 3, y - 23, 3, 2, '#40333a');
    const h = wind ? 24 : 11;
    line(x + forward * 5, y - 14, x + forward * 10, y - h, tint, 2);
    line(x + forward * 10, y - h, x + forward * (wind ? 6 : 17), y - h - 9, '#c2b5a1', 2);
  } else if (kind === 'bat') {
    const flap = wind ? -8 : Math.round(Math.sin(time * (enemy.awake ? 23 : 8) + enemy.homeX) * 5);
    const height = enemy.awake ? 12 + Math.round(Math.sin(time * 7) * 2) : 14;
    const yy = y - height;
    shape([[x - 3, yy - 1], [x - 15, yy - 4 + flap], [x - 18, yy + flap], [x - 13, yy + 7], [x - 7, yy + 3], [x, yy + 5], [x + 8, yy + 2], [x + 14, yy + 7], [x + 18, yy + flap], [x + 13, yy - 5 + flap], [x + 3, yy - 1]], tint);
    rect(x - 4, yy - 5, 8, 8, '#433341');
    rect(x - 3, yy - 2, 2, 1, '#e5a487');
    rect(x + 1, yy - 2, 2, 1, '#e5a487');
  } else if (kind === 'snake') {
    const aim = Math.atan2(faceY, faceX);
    const links = Array.from({ length: 7 }, (_, i) => {
      const tail = i / 6;
      const spread = Math.sin(time * 8 + i * .9) * (wind ? 5 : 3);
      return wind ? [x + Math.cos(i * .82 + aim) * (8 - i * .4), y - 2 + Math.sin(i * .82 + aim) * 5]
        : [x - faceX * tail * 17 - faceY * spread, y - faceY * tail * 17 + faceX * spread];
    });
    for (let i = links.length - 1; i >= 0; i--) disc(links[i][0], links[i][1], 5 - i * .45, 3 - i * .21, tint);
    rect(x + faceX * 4 - 3, y + faceY * 4 - (wind ? 8 : 4), 7, 5, '#cbb375');
    rect(x + faceX * 5 + 1, y + faceY * 5 - (wind ? 7 : 3), 1, 1, '#28232d');
  } else if (kind === 'spider') {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const yy = y - 9 + i * 4;
        const gait = phase === 'idle' ? 0 : (i % 2 ? stride : -stride);
        line(x + side * 4, yy + 2, x + side * (11 - Math.abs(1 - i)), yy - 4 + gait, tint);
        line(x + side * (11 - Math.abs(1 - i)), yy - 4 + gait, x + side * 15, yy + (wind ? 1 : 4) + gait, tint);
      }
    }
    disc(x, y - 6, 8, 7, '#51414e');
    disc(x, y - 7, 6, 5, tint);
    rect(x - 3, y - 2, 2, 2, '#e0a07e');
    rect(x + 2, y - 2, 2, 2, '#e0a07e');
  } else if (kind === 'scorpion') {
    for (const side of [-1, 1]) {
      line(x + side * 4, y - 7, x + side * 11, y - 1 + stride, tint);
      line(x + side * 4, y - 4, x + side * 12, y + 1 - stride, tint);
      line(x + side * 4, y - 9, x + side * 12, y - 10, tint, 2);
      disc(x + side * 13, y - 10, 4, 3, '#a76b56');
    }
    disc(x, y - 5, 9, 6, tint);
    line(x, y - 6, x - forward * 6, y - (wind ? 22 : 14), '#b38764', 3);
    line(x - forward * 6, y - (wind ? 22 : 14), x + forward * 4, y - (wind ? 25 : 12), tint, 3);
    rect(x + forward * 4 - 2, y - (wind ? 24 : 12), 4, 3, '#744944');
  } else {
    line(x - forward * 5, y - 2, x - forward * 13, y + stride, '#9b6b61');
    disc(x - forward * 2, y - 4, 8, 5, tint);
    shape([[x + forward * 2, y - 9], [x + forward * 8, y - 8], [x + forward * 12, y - 4], [x + forward * 3, y - 2]], '#b49a88');
    rect(x + forward * 6, y - 7, 2, 2, wind ? '#f0a680' : '#41313b');
  }
  if (enemy.slow > 0) {
    sparkle(b, x - 11, y - 10, '#8fd3cf', 2);
    sparkle(b, x + 9, y - 18, '#b0ddcf', 2);
  }
  if (enemy.awake && enemy.hp < enemy.maxHp) {
    rect(x - 9, y - (kind === 'skeleton' ? 33 : 26), 18, 2, '#252129');
    rect(x - 9, y - (kind === 'skeleton' ? 33 : 26), Math.ceil(18 * enemy.hp / enemy.maxHp), 2, '#bf7d69');
  }
}

function wind(b, width, height, time, intensity = 1) {
  for (let i = 0; i < 54; i++) {
    const x = ((hash(i, 4) * width + time * (21 + i % 7 * 10)) % width + width) % width;
    const y = (hash(i, 7) * height + x * .065) % height;
    const length = i % 6 === 0 ? 11 : 1 + i % 3;
    b.rect(x, y, length, 1, i % 3 === 0 ? `rgba(247,220,171,${.23 * intensity})` : `rgba(241,183,130,${.22 * intensity})`);
  }
}

function titleScene(ctx, b, width, height, time) {
  const { rect, shape, line, disc } = b;
  const bands = ['#322439', '#423044', '#55384a', '#67434c', '#79504f', '#905c54', '#ab6d59', '#bf7a5e'];
  bands.forEach((color, i) => rect(0, i * 18, width, 18, color));
  disc(width * .783, 66, 34, 34, '#d99568');
  disc(width * .783, 65, 30, 30, '#eab380');
  rect(width * .783 - 27, 74, 54, 2, '#c58769');
  rect(width * .783 - 20, 85, 40, 2, '#c58769');
  const ridges = [
    { base: 123, high: 48, color: '#674655', lit: '#80525b', step: 58, seed: 1 },
    { base: 144, high: 62, color: '#53394a', lit: '#694354', step: 70, seed: 2 },
    { base: 173, high: 88, color: '#3e2d3f', lit: '#563949', step: 88, seed: 5 },
  ];
  for (const ridge of ridges) {
    const points = [[-20, ridge.base]];
    for (let x = -30, i = 0; x < width + 60; x += ridge.step, i++) {
      const top = ridge.base - 17 - hash(i, ridge.seed, 9) * ridge.high;
      points.push([x, ridge.base - 16], [x + 11, top + 18], [x + 23, top + 2], [x + 40, top], [x + 46, top + 14], [x + 58, ridge.base - 11]);
    }
    points.push([width + 60, ridge.base + 10], [-20, ridge.base + 12]);
    shape(points, ridge.color);
    for (let i = 2; i < points.length - 4; i += 6) {
      const [x, y] = points[i];
      line(x, y + 9, x + 17, y + 7, ridge.lit, 2);
      line(x - 1, y + 17, x + 38, y + 14, ridge.lit, 1);
    }
  }
  rect(0, 174, width, height - 174, '#a47658');
  shape([[0, 165], [72, 152], [163, 159], [226, 150], [337, 155], [423, 144], [480, 155], [480, 216], [0, 234]], '#896053');
  shape([[0, 181], [78, 171], [213, 182], [342, 176], [480, 167], [480, 201], [314, 198], [190, 218], [0, 211]], '#a4755b');
  shape([[0, 222], [92, 209], [217, 220], [345, 192], [480, 203], [480, 254], [365, 250], [240, 260], [0, 238]], '#b78c69');
  shape([[0, 260], [87, 241], [200, 243], [295, 226], [380, 237], [480, 225], [480, 270], [0, 270]], '#78564d');
  for (let i = 0; i < 196; i++) {
    const x = hash(i, 17) * width;
    const y = 159 + hash(i, 18) * 111;
    const l = 1 + hash(i, 20) * (y - 145) / 9;
    rect(x, y, l, 1, i % 3 ? '#e2ab7e41' : '#4a2d3b59');
  }
  shape([[327, 197], [363, 202], [425, 218], [434, 225], [401, 223], [343, 209]], '#3d2c3b66');
  ctx.save();
  ctx.translate(344, 195);
  ctx.scale(2.4, 2.4);
  paintPlayer(b, { x: 0, y: 0, faceX: 1, faceY: .15, moving: false, weapons: [], weaponIndex: -1 }, time, null);
  ctx.restore();
  shape([[411, 268], [419, 245], [437, 239], [445, 217], [471, 207], [498, 217], [498, 275]], '#332a39');
  shape([[421, 256], [438, 245], [458, 242], [481, 222], [495, 227], [489, 239], [459, 252]], '#4e3a46');
  wind(b, width, height, time * .75);
  const fade = ctx.createLinearGradient(0, 0, width * .75, 0);
  fade.addColorStop(0, '#15131ceb');
  fade.addColorStop(.58, '#1a162c6a');
  fade.addColorStop(1, '#231a3100');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, width, height);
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
    sparkle(b, tx, ty - 36 - Math.sin(game.time * 4) * 2, '#f4d0a1', 3);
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

function shotArt(b, shot) {
  const spell = SPELLS[shot.kind];
  const norm = Math.hypot(shot.vx, shot.vy) || 1;
  for (let i = 0; i < 4; i++) {
    const x = shot.x - shot.vx * i * 4 / norm;
    const y = shot.y - shot.vy * i * 4 / norm;
    b.disc(x, y, 5 - i, 4 - i, spell.color);
  }
  sparkle(b, shot.x, shot.y, '#f4e3c4', 2);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const b = brush(ctx);
  const { width, height } = canvas;
  let cameraX = 0;
  let cameraY = 0;
  let previousScene;
  let title = false;
  ctx.imageSmoothingEnabled = false;

  return function render(game, dt) {
    const { world, player, time, scene, opening } = game;
    if (game.mode === 'title' || game.mode === 'confirm' || ['controls', 'settings'].includes(game.mode) && game.returnMenu === 'title') {
      titleScene(ctx, b, width, height, time);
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
    for (let y = bounds.top; y <= bounds.bottom; y++) {
      for (let x = bounds.left; x <= bounds.right; x++) {
        const tile = world.tiles[y]?.[x];
        if (tile && tile !== '#' && tile !== ' ') floorTile(b, tile, x, y, desert);
      }
    }
    if (desert) paintDesertShadows(b, world, bounds);
    for (let y = bounds.top; y <= bounds.bottom; y++) {
      for (let x = bounds.left; x <= bounds.right; x++) {
        if (world.tiles[y]?.[x] === '#') rockTile(b, world, x, y, desert);
      }
    }
    const onScreen = (entity) => entity.x >= left - 140 && entity.x <= left + width + 140 && entity.y >= top - 140 && entity.y <= top + height + 140;
    const actors = game.activeObjects().filter(onScreen).map((obj) => [obj.y, () => paintObject(b, obj, game)]);
    const enemies = [...new Set([...game.enemies, game.boss].filter(Boolean))].filter((enemy) => !enemy.dead && onScreen(enemy));
    for (const enemy of enemies) {
      attackTell(ctx, enemy);
      actors.push([enemy.y, () => paintEnemy(b, enemy, time)]);
    }
    actors.push([player.y, () => {
      paintPlayer(b, player, time, opening, game.mode === 'dead');
      if (opening === null && game.mode !== 'dead') paintWeapon(b, player, time);
    }]);
    actors.sort((a, z) => a[0] - z[0]);
    actors.forEach(([, paint]) => paint());
    game.projectiles.forEach((shot) => shotArt(b, shot));
    for (const particle of game.particles) {
      ctx.globalAlpha = Math.min(1, particle.life / particle.maxLife * 1.5);
      b.rect(particle.x, particle.y, Math.ceil(particle.size), Math.ceil(particle.size), particle.color);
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
        const yy = frost.y - 14 + (hand.y - frost.y + 14) * t + Math.sin(i * 1.2) * 2;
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
    vignette(ctx, width, height, player.x - left, player.y - top - 15, desert ? .35 : .72);
    if (desert) {
      const cave = world.objects.find((obj) => obj.type === 'entrance');
      const intensity = Math.min(1, Math.hypot(cave.x - player.x, cave.y - player.y) / 220);
      wind(b, width, height, time, intensity);
    }
    locator(b, game, left, top, width, height);
  };
}
