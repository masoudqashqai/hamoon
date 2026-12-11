import { TILE } from './world.js';
import { courts, wallFaces, paintSurface } from './art.js';

const CHUNK = 10;
const SHIFT = 6;
const walkable = tile => tile && tile !== '#' && tile !== ' ';

// Each floor painting spans a chamber. Center the cistern's inlay between the well and the brazier.
function floor(ctx, world, x, y) {
  const tile = world.tiles[y][x];
  const theme = world.themeAt((x + .5) * TILE, (y + .5) * TILE);
  const kiln = theme === 'kiln', water = theme === 'water';
  const hub = x >= 43 && x <= 53 && y >= 31 && y <= 44;
  const entry = y >= 64 && y <= 69;
  const east = water || (!kiln && !hub && !entry);
  const south = kiln || (!water && !hub && !entry);
  const cols = hub ? 11 : entry ? 7 : water ? 10 : 12;
  const rows = hub ? 12 : entry ? 7 : 10;
  const ox = hub ? 43 : entry ? 45 : water ? 62 : 24;
  const oy = hub ? 33 : entry ? 64 : water ? 39 : 40;
  const w = courts.width / 2, h = courts.height / 2;
  const mod = (v, n) => (v % n + n) % n;
  const sx = (east ? w : 0) + mod(x - ox, cols) * w / cols;
  const sy = (south ? h : 0) + mod(y - oy, rows) * h / rows;
  const px = x * TILE, py = y * TILE;
  ctx.drawImage(courts, sx, sy, w / cols, h / rows, px, py, TILE, TILE);
  ctx.fillStyle = water ? '#10303c4d' : kiln ? '#3622294d' : '#1f202e48';
  ctx.fillRect(px, py, TILE, TILE);

  // The wall foot darkens the adjoining floor, even when the foreground wall fades.
  for (const [dx, dy, reach] of [[0, -1, 21], [-1, 0, 10], [1, 0, 13], [0, 1, 7]]) {
    if (world.tiles[y + dy]?.[x + dx] !== '#') continue;
    const ex = px + (dx > 0 ? TILE : 0), ey = py + (dy > 0 ? TILE : 0);
    const shade = ctx.createLinearGradient(ex, ey, ex - dx * reach, ey - dy * reach);
    shade.addColorStop(0, '#0f1024a8');
    shade.addColorStop(1, '#13122500');
    ctx.fillStyle = shade;
    ctx.fillRect(px, py, TILE, TILE);
  }
  if (tile === 't' && !hub && !entry && !water && !kiln) {
    ctx.fillStyle = '#afa18312';
    ctx.fillRect(px, py, TILE, TILE);
  }
}

function floorChunk(world, cx, cy) {
  const canvas = document.createElement('canvas');
  const size = CHUNK * TILE;
  canvas.width = canvas.height = size * 2;
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);
  ctx.translate(-cx * size, -cy * size);
  for (let y = cy * CHUNK; y < (cy + 1) * CHUNK; y++) {
    for (let x = cx * CHUNK; x < (cx + 1) * CHUNK; x++) {
      if (walkable(world.tiles[y]?.[x])) floor(ctx, world, x, y);
    }
  }
  return canvas;
}

function wall(ctx, world, x, y, player, rise) {
  const px = x * TILE, py = y * TILE;
  const foot = py + TILE;
  const south = walkable(world.tiles[y + 1]?.[x]);
  const east = walkable(world.tiles[y]?.[x + 1]);
  const kiln = world.themeAt(px, foot) === 'kiln';
  ctx.save();
  // Cut away just the masonry between the camera and a nearby actor.
  const across = Math.min(player.x - px + SHIFT + 12, px + TILE + 12 - player.x) / 12;
  const behind = Math.min(py - player.y, player.y - py + rise + 6) / 6;
  ctx.globalAlpha *= 1 - .58 * Math.max(0, Math.min(1, across, behind));
  if (east) {
    ctx.save();
    ctx.transform(SHIFT / TILE, rise / TILE, 0, 1, px + TILE - SHIFT, py - rise);
    ctx.drawImage(wallFaces, wallFaces.width * .22, kiln ? wallFaces.height / 2 : 0,
      wallFaces.width * .19, wallFaces.height / 2, 0, 0, TILE, TILE);
    ctx.fillStyle = '#0c111d92';
    ctx.fillRect(0, 0, TILE, TILE);
    ctx.restore();
  }
  if (south) {
    ctx.save();
    // Two map cells form one arch. The upper course recedes into the room.
    ctx.transform(1, 0, SHIFT / rise, 1, px - SHIFT, foot - rise);
    ctx.drawImage(wallFaces, (x % 8) * wallFaces.width / 8, kiln ? wallFaces.height / 2 : 0,
      wallFaces.width / 8, wallFaces.height / 2, 0, 0, TILE + .12, rise);
    ctx.fillStyle = kiln ? '#321e2938' : '#24203536';
    ctx.fillRect(0, 0, TILE, rise);
    ctx.restore();
  }
  // The cap stays dark so recesses and the warm lip of the vault read at game scale.
  ctx.translate(-SHIFT, -rise);
  paintSurface(ctx, '#', x, y, false);
  ctx.fillStyle = '#141523c4';
  ctx.fillRect(px, py, TILE + .12, TILE + .12);
  if (south) {
    ctx.fillStyle = '#c3996f9c';
    ctx.fillRect(px, foot - 1.4, TILE, 1.4);
  }
  ctx.restore();
}

export function createDungeonArt(world, groundScaleY = 1) {
  const rise = 28 / groundScaleY;
  const chunks = new Map();
  // Place lamps on solid vault faces, with spaces of darkness between the pools.
  const lamps = [];
  const interior = new Path2D();
  for (let y = 0; y < world.height; y++) {
    for (const match of world.tiles[y].matchAll(/[^# ]+/g)) {
      interior.rect(match.index * TILE, y * TILE, match[0].length * TILE, TILE);
    }
  }
  for (let y = 1; y < world.height - 1; y++) {
    for (let x = 1; x < world.width - 1; x++) {
      if (world.tiles[y][x] !== '#' || !walkable(world.tiles[y + 1][x])) continue;
      if ((x + 3 * y) % 7 !== 0 || !walkable(world.tiles[y + 1][x - 1])) continue;
      lamps.push({ x: (x + .5) * TILE - 2, y: (y + 1) * TILE - 12, radius: 83, fire: true, wall: true });
    }
  }
  return {
    lamps, interior,
    paint(ctx, bounds, actors, player) {
      const minX = Math.max(0, Math.floor(bounds.left / CHUNK));
      const minY = Math.max(0, Math.floor(bounds.top / CHUNK));
      const maxX = Math.min(Math.floor((world.width - 1) / CHUNK), Math.floor(bounds.right / CHUNK));
      const maxY = Math.min(Math.floor((world.height - 1) / CHUNK), Math.floor(bounds.bottom / CHUNK));
      const size = CHUNK * TILE;
      for (let cy = minY; cy <= maxY; cy++) for (let cx = minX; cx <= maxX; cx++) {
        const key = cy * world.width + cx;
        if (!chunks.has(key)) {
          if (chunks.size >= 18) chunks.delete(chunks.keys().next().value);
          chunks.set(key, floorChunk(world, cx, cy));
        }
        ctx.drawImage(chunks.get(key), cx * size, cy * size, size, size);
      }
      for (let y = bounds.top; y <= bounds.bottom + 1; y++) {
        for (let x = bounds.left; x <= bounds.right; x++) {
          if (world.tiles[y]?.[x] === '#') actors.push([(y + 1) * TILE - .1, () => wall(ctx, world, x, y, player, rise)]);
        }
      }
    },
  };
}
