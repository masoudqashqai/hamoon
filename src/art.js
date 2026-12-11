import atlasUrl from './art/sprites.webp';
import coverUrl from './art/cover.webp';
import sandUrl from './art/sand.webp';
import masonryUrl from './art/masonry.webp';
import motionUrl from './art/motion.webp';
import motionFrames from './art/motion.json';
import tweenUrl from './art/inbetweens.webp';
import tweenFrames from './art/inbetweens.json';
import courtUrl from './art/courts.webp';
import wallUrl from './art/vault-walls.webp';
import frames from './art/frames.json';
import heroUrl from './art/hamoon.webp';
import heroFrames from './art/hamoon.json';

function loadImage(url) {
  const img = new Image();
  img.src = url;
  return img;
}

const atlas = loadImage(atlasUrl);
const hero = loadImage(heroUrl);
export const cover = loadImage(coverUrl);
export const sand = loadImage(sandUrl);
const masonry = loadImage(masonryUrl);
const motion = loadImage(motionUrl);
const tweens = loadImage(tweenUrl);
const poseFrames = { ...frames, ...motionFrames, ...tweenFrames, ...heroFrames };
const sheetFor = name => heroFrames[name] ? hero : tweenFrames[name] ? tweens : motionFrames[name] ? motion : atlas;
export const courts = loadImage(courtUrl);
export const wallFaces = loadImage(wallUrl);
export const artReady = Promise.all([cover, atlas, hero, sand, masonry, courts, wallFaces, motion, tweens].map(image => image.decode()));

// Small masks are cached per pose. Project its actual outline onto the floor and
// glaze the side facing the strongest light without tinting transparent pixels.
const masks = new Map();
function material(name, variant) {
  const key = name + variant;
  if (masks.has(key)) return masks.get(key);
  const [x, y, w, h] = poseFrames[name];
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(sheetFor(name), x, y, w, h, 0, 0, w, h);
  ctx.globalCompositeOperation = 'source-in';
  if (variant === 'shadow') ctx.fillStyle = '#171126';
  else {
    const right = variant.endsWith('R');
    const shade = ctx.createLinearGradient(right ? w : 0, 0, right ? 0 : w, h * .73);
    shade.addColorStop(0, variant.startsWith('warm') ? '#ffcb88' : '#b0e5f6');
    shade.addColorStop(.51, '#00000000');
    shade.addColorStop(1, '#18172aaf');
    ctx.fillStyle = shade;
  }
  ctx.fillRect(0, 0, w, h);
  masks.set(key, canvas);
  return canvas;
}

export function sprite(ctx, name, x, y, { width, height, scale, anchor, base = 1, flip = false, rotation = 0, stretch = 1, light, shadowOnly = false } = {}) {
  const [sx, sy, sw, sh, foot = .5] = poseFrames[name];
  const ratio = scale ?? (width ? width / sw : height / sh);
  const w = sw * ratio, h = height ?? sh * ratio;
  ctx.save();
  ctx.translate(x, y);
  if (shadowOnly) {
    ctx.transform(1, 0, -light.dx, -light.dy, 0, 0);
    ctx.globalAlpha *= light.opacity;
  }
  ctx.rotate(rotation);
  ctx.scale(flip ? -1 : 1, stretch);
  const left = -w * (anchor ?? foot), top = -h * base;
  if (shadowOnly) ctx.drawImage(material(name, 'shadow'), left, top, w, h);
  else {
    ctx.drawImage(sheetFor(name), sx, sy, sw, sh, left, top, w, h);
    if (light) {
      ctx.globalAlpha *= light.power;
      const side = (light.dx < 0) !== flip ? 'R' : 'L';
      ctx.drawImage(material(name, (light.fire ? 'warm' : 'cool') + side), left, top, w, h);
    }
  }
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
