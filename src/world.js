export const TILE = 32;

// Floor: . sand/stone, s salt, c cistern, k kiln, w qanat, t tile, a arena.
// # is a solid face. A space is the solid void beyond the exposed faces.
const FLOOR = new Set(['.', 's', 'c', 'k', 'w', 't', 'a']);
const point = (tx, ty) => ({ x: (tx + 0.5) * TILE, y: (ty + 0.5) * TILE });
const object = (id, type, tx, ty, fields = {}) => ({ id, type, ...point(tx, ty), ...fields });
const enemy = (id, kind, tx, ty) => ({ id, kind, ...point(tx, ty) });

function makeGrid(width, height, fill = ' ') {
  return Array.from({ length: height }, () => Array(width).fill(fill));
}

function room(grid, x1, y1, x2, y2, tile = '.') {
  for (let y = y1; y <= y2; y++) {
    for (let x = x1; x <= x2; x++) grid[y][x] = tile;
  }
}

function corridor(grid, bends, tile, halfWidth = 1) {
  for (let i = 1; i < bends.length; i++) {
    const [x1, y1] = bends[i - 1];
    const [x2, y2] = bends[i];
    if (x1 !== x2 && y1 !== y2) throw new Error('Corridors require right-angle bends');
    room(grid, Math.min(x1, x2) - halfWidth, Math.min(y1, y2) - halfWidth,
      Math.max(x1, x2) + halfWidth, Math.max(y1, y2) + halfWidth, tile);
  }
}

function exposeWalls(grid) {
  const inside = (x, y) => FLOOR.has(grid[y]?.[x]);
  return grid.map((row, y) => row.map((tile, x) => {
    if (tile !== ' ') return tile;
    return inside(x - 1, y) || inside(x + 1, y) || inside(x, y - 1) || inside(x, y + 1) ? '#' : ' ';
  }).join(''));
}

function buildDesert() {
  const width = 54;
  const height = 37;
  const grid = makeGrid(width, height, '.');
  room(grid, 0, 0, width - 1, 0, '#');
  room(grid, 0, height - 1, width - 1, height - 1, '#');
  room(grid, 0, 0, 0, height - 1, '#');
  room(grid, width - 1, 0, width - 1, height - 1, '#');

  // Salt shore and the interrupted line of tracks leading toward the mountain.
  room(grid, 2, 20, 17, 26, 's');
  room(grid, 4, 17, 13, 20, 's');
  room(grid, 6, 21, 12, 21, '#');
  room(grid, 6, 22, 8, 22, '#');
  room(grid, 13, 25, 16, 25, 's');
  room(grid, 18, 22, 24, 23, 's');
  room(grid, 25, 21, 29, 22, 's');
  room(grid, 30, 18, 37, 20, 's');

  // Narrow, asymmetrical kalut ridges. The largest mass frames the white robe.
  room(grid, 3, 5, 7, 13, '#');
  room(grid, 4, 2, 6, 6, '#');
  room(grid, 12, 7, 16, 12, '#');
  room(grid, 13, 9, 18, 10, '#');
  room(grid, 20, 12, 24, 16, '#');
  room(grid, 21, 10, 23, 12, '#');
  room(grid, 27, 24, 31, 26, '#');
  room(grid, 30, 25, 34, 28, '#');
  room(grid, 34, 1, 52, 8, '#');
  room(grid, 38, 7, 50, 11, '#');
  room(grid, 37, 10, 39, 13, '#');
  room(grid, 45, 10, 51, 15, '#');
  room(grid, 50, 11, 52, 18, '#');
  room(grid, 42, 9, 44, 13);
  room(grid, 41, 12, 44, 14, 's');
  room(grid, 36, 31, 44, 33, '#');

  const objects = [
    object('salt-ridge', 'landmark', 10, 23, { name: 'Salt ridge', story: 'saltRidge', landmark: 'salt' }),
    object('old-man', 'npc', 39, 15, { name: 'The blind old man', story: 'oldman' }),
    object('mountain', 'entrance', 43, 10, { name: 'Mountain fissure' }),
  ];
  return { id: 'desert', width, height, spawn: point(10, 24), tiles: exposeWalls(grid), objects, enemies: [], themeAt: () => 'desert' };
}

function buildDungeon() {
  const width = 98;
  const height = 73;
  const grid = makeGrid(width, height);

  // The descent, cistern, gate and arena all share the mountain's central axis.
  corridor(grid, [[48, 65], [48, 60], [53, 60], [53, 53], [48, 53], [48, 42]], '.');
  room(grid, 45, 64, 51, 69, 't');
  room(grid, 46, 49, 51, 55);
  room(grid, 43, 33, 53, 44, 'c');
  room(grid, 45, 31, 51, 34, 't');
  corridor(grid, [[48, 32], [48, 22]], 'a');
  room(grid, 38, 9, 58, 23, 'a');
  room(grid, 43, 8, 53, 11, 'a');

  // West: a collapsed kiln, a plastered inscription room and a low firing vault.
  corridor(grid, [[43, 39], [37, 39], [37, 45], [31, 45]], 'k');
  room(grid, 24, 40, 33, 49, 'k');
  room(grid, 28, 44, 30, 46, '#');
  corridor(grid, [[27, 40], [27, 34], [19, 34], [19, 27]], 'k');
  room(grid, 13, 20, 23, 29, 'k');
  room(grid, 15, 20, 21, 23, 't');
  corridor(grid, [[14, 24], [9, 24], [9, 30], [7, 30], [7, 37]], 'k');
  room(grid, 4, 35, 14, 44, 'k');
  room(grid, 5, 38, 7, 41, '#');
  corridor(grid, [[10, 42], [10, 48], [17, 48], [17, 53]], 'k');
  room(grid, 12, 52, 22, 60, 'k');
  room(grid, 14, 57, 21, 60, 't');
  corridor(grid, [[26, 48], [26, 57], [32, 57]], 'k');
  room(grid, 31, 54, 36, 61, 'k');
  corridor(grid, [[35, 55], [39, 55], [39, 50]], 'k');
  corridor(grid, [[35, 60], [40, 60], [40, 52]], 'k');
  room(grid, 36, 48, 42, 52, 'k');
  room(grid, 38, 48, 41, 49, 't');
  room(grid, 36, 56, 38, 58, '#');

  // East: a dry channel, a drained reservoir and the mineral-encrusted seepage.
  corridor(grid, [[53, 39], [58, 39], [58, 44], [65, 44]], 'w');
  room(grid, 62, 39, 71, 49, 'w');
  room(grid, 63, 46, 65, 48, '#');
  corridor(grid, [[68, 47], [68, 53], [75, 53], [75, 61]], 'w');
  room(grid, 72, 59, 83, 67, 'w');
  room(grid, 76, 61, 79, 65, 't');
  corridor(grid, [[81, 62], [88, 62], [88, 55], [91, 55], [91, 48]], 'w');
  room(grid, 87, 42, 94, 51, 'w');
  room(grid, 88, 46, 89, 49, '#');
  corridor(grid, [[91, 44], [91, 36], [83, 36], [83, 30]], 'w');
  room(grid, 77, 24, 87, 32, 'w');
  room(grid, 79, 24, 85, 26, 't');
  corridor(grid, [[68, 40], [68, 34], [72, 34]], 'w');
  room(grid, 68, 28, 74, 34, 'w');
  corridor(grid, [[69, 29], [69, 23], [65, 23], [65, 18]], 'w');
  corridor(grid, [[73, 29], [73, 23], [73, 18]], 'w');
  room(grid, 64, 15, 74, 21, 'w');
  room(grid, 68, 17, 71, 20, '#');
  room(grid, 65, 15, 73, 15, 't');

  const checkpoint = object('checkpoint', 'checkpoint', 48, 42, { name: 'Cistern checkpoint', footing: [10, 5, -2] });
  const gate = object('boss-gate', 'gate', 48, 29, {
    name: 'Two-socket gate',
    story: 'gate',
    cells: [[47, 29], [48, 29], [49, 29]],
  });
  const objects = [
    checkpoint,
    gate,
    object('arena-threshold', 'threshold', 48, 25, { name: 'Arena threshold' }),
    object('carving', 'ending', 48, 8, { y: 8 * TILE + 3, name: 'The carving', story: 'ending' }),
    object('dry-cistern', 'landmark', 48, 37, { name: 'Dry cistern', story: 'cistern', landmark: 'cistern', footing: [30, 13, -8] }),
    object('left-return', 'shortcut', 43, 42, { name: 'Take the kiln shaft', landmark: 'grate', footing: [12, 6, 0], destination: point(20, 58), requires: 'copper' }),
    object('right-return', 'shortcut', 52.7, 42, { name: 'Descend the qanat steps', landmark: 'steps', footing: [12, 6, 0], destination: point(85, 26), requires: 'stone' }),
    object('starter-sword', 'item', 48, 65, { name: 'Salt-worn shamshir', hint: 'Pick up the shamshir', item: 'sword', durability: 18 }),
    object('descent-health', 'item', 52, 58, { name: 'Health flask', item: 'health' }),
    object('cistern-mana', 'item', 51, 36, { name: 'Mana flask', item: 'mana' }),

    object('cracked-kiln', 'landmark', 30, 43, { name: 'Cracked kiln', story: 'crackedKiln', landmark: 'kiln', footing: [20, 9, -5] }),
    object('fire-inscription', 'inscription', 18, 21, { name: 'Fire inscription', spell: 'fire', story: 'fire' }),
    object('kiln-axe', 'item', 16, 23, { name: 'Kiln axe', item: 'axe' }),
    object('furnace-health', 'item', 12, 41, { name: 'Health flask', item: 'health' }),
    object('kiln-closet-sword', 'item', 34, 58, { name: 'Spare sword', item: 'sword' }),
    object('kiln-closet-mana', 'item', 34, 59, { name: 'Mana flask', item: 'mana' }),
    object('ash-lift', 'landmark', 40, 49, { name: 'Ash lift', story: 'ashLift', landmark: 'winch', footing: [13, 5, -3] }),
    object('copper-key', 'key', 17, 58, { name: 'Copper key', key: 'copper' }),
    object('kiln-return', 'shortcut', 21, 58, { name: 'Kiln air shaft', landmark: 'grate', footing: [12, 6, 0], destination: point(45, 42), story: 'returnKiln', requires: 'copper' }),

    object('hanging-bucket', 'landmark', 66, 42, { name: 'Hanging bucket', story: 'hangingBucket', landmark: 'bucket', footing: [9, 4, -2] }),
    object('qanat-sword', 'item', 72, 31, { name: 'Canal sword', item: 'sword' }),
    object('qanat-health', 'item', 72, 32, { name: 'Health flask', item: 'health' }),
    object('sluice-dial', 'landmark', 69, 15, { name: 'Sluice dial', story: 'sluiceDial', landmark: 'bucket' }),
    object('ice-inscription', 'inscription', 77, 64, { name: 'Ice inscription', spell: 'ice', story: 'ice' }),
    object('reservoir-mana', 'item', 79, 66, { name: 'Mana flask', item: 'mana' }),
    object('seepage-health', 'item', 93, 46, { name: 'Health flask', item: 'health' }),
    object('stone-key', 'key', 82, 25, { name: 'Pale stone key', key: 'stone' }),
    object('water-axe', 'item', 79, 25, { name: 'Stoneworker axe', item: 'axe' }),
    object('water-return', 'shortcut', 86, 26, { name: 'Qanat steps', landmark: 'steps', footing: [12, 6, 0], destination: point(51, 42), story: 'returnWater', requires: 'stone' }),
  ];

  const enemies = [
    enemy('descent-skeleton', 'skeleton', 48, 52),
    enemy('kiln-rat', 'rat', 36, 45),
    enemy('kiln-scorpion', 'scorpion', 26, 43),
    enemy('plaster-bat', 'bat', 22, 28),
    enemy('furnace-skeleton', 'skeleton', 10, 37),
    enemy('closet-rat', 'rat', 31, 57),
    enemy('vault-scorpion', 'scorpion', 18, 56),
    enemy('bucket-snake', 'snake', 67, 45),
    enemy('qanat-spider', 'spider', 71, 34),
    enemy('reservoir-skeleton', 'skeleton', 74, 63),
    enemy('seepage-bat', 'bat', 92, 48),
    enemy('mineral-spider', 'spider', 85, 29),
  ];

  return {
    id: 'dungeon', width, height, spawn: point(48, 67), tiles: exposeWalls(grid), objects, enemies, checkpoint: point(48, 43), gate,
    furnishings: objects.filter(obj => obj.footing),
    boss: point(48, 15),
    arena: { left: 38 * TILE, top: 8 * TILE, right: 59 * TILE, bottom: 24 * TILE },
    themeAt(x, y) {
      if (y < 29 * TILE && x >= 38 * TILE && x < 59 * TILE) return 'arena';
      if (x < 43 * TILE) return 'kiln';
      if (x >= 54 * TILE) return 'water';
      return 'dungeon';
    },
  };
}

export const WORLDS = { desert: buildDesert(), dungeon: buildDungeon() };

export function tileAt(world, x, y) {
  return world.tiles[Math.floor(y / TILE)]?.[Math.floor(x / TILE)] ?? ' ';
}

export function isSolid(world, x, y, flags = {}) {
  if (!FLOOR.has(tileAt(world, x, y))) return true;
  for (const prop of world.furnishings ?? []) {
    const [rx, ry, offsetY] = prop.footing;
    if (((x - prop.x) / rx) ** 2 + ((y - prop.y - offsetY) / ry) ** 2 < 1) return true;
  }
  const tx = Math.floor(x / TILE);
  const ty = Math.floor(y / TILE);
  return Boolean((!flags.gateOpen || flags.arenaLocked) && world.gate?.cells.some(([cx, cy]) => cx === tx && cy === ty));
}
