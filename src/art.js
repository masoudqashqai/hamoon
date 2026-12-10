import atlasUrl from './art/sprites.webp';
import coverUrl from './art/cover.webp';
import sandUrl from './art/sand.webp';
import masonryUrl from './art/masonry.webp';
import frames from './art/frames.json';

function loadImage(url) {
  const img = new Image();
  img.src = url;
  return img;
}

const atlas = loadImage(atlasUrl);
export const cover = loadImage(coverUrl);
export const sand = loadImage(sandUrl);
const masonry = loadImage(masonryUrl);
export const artReady = Promise.all([cover, atlas, sand, masonry].map(image => image.decode()));

export function sprite(ctx, name, x, y, { width, height, scale, anchor, base = 1, flip = false, rotation = 0, stretch = 1 } = {}) {
  const [sx, sy, sw, sh, foot = .5] = frames[name];
  const ratio = scale ?? (width ? width / sw : height / sh);
  const w = sw * ratio, h = height ?? sh * ratio;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.scale(flip ? -1 : 1, stretch);
  ctx.drawImage(atlas, sx, sy, sw, sh, -w * (anchor ?? foot), -h * base, w, h);
  ctx.restore();
}

export function paintSurface(ctx, tile, tx, ty, desert) {
  // A continuous patch spans four map cells, preserving the scale of the stones.
  const patch = masonry.width / 2;
  const cell = patch / 4;
  const east = !desert && ['.', 'c', 'a', 't', 'w'].includes(tile);
  const south = !desert && ['#', 'k', 't', 'w'].includes(tile);
  const sx = (east ? patch : 0) + tx % 4 * cell;
  const sy = (south ? patch : 0) + ty % 4 * cell;
  ctx.drawImage(masonry, sx, sy, cell, cell, tx * 32, ty * 32, 32, 32);
}

export function itemIcon(name) {
  const [x, y, w, h] = frames[name];
  const span = Math.max(w, h);
  const icon = document.createElement('span');
  icon.className = 'item-icon';
  icon.setAttribute('aria-hidden', 'true');
  const art = document.createElement('i');
  art.style.width = (w / span * 100) + '%';
  art.style.height = (h / span * 100) + '%';
  art.style.backgroundImage = 'url("' + atlasUrl + '")';
  art.style.backgroundSize = (atlas.naturalWidth / w * 100) + '% ' + (atlas.naturalHeight / h * 100) + '%';
  art.style.backgroundPosition = (x / (atlas.naturalWidth - w) * 100) + '% ' + (y / (atlas.naturalHeight - h) * 100) + '%';
  icon.append(art);
  return icon;
}
