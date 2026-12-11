import { footfall, STRIDE } from './gait.js';

export const WEAPONS = Object.freeze({
  sword: Object.freeze({ name: 'Sword', damage: 21, reach: 40, arc: 2.15, startup: 0.075, active: 0.105, recovery: 0.21, durability: 34, stagger: 0.08 }),
  axe: Object.freeze({ name: 'Axe', damage: 34, reach: 47, arc: 2.55, startup: 0.195, active: 0.14, recovery: 0.305, durability: 24, stagger: 0.23 }),
  fist: Object.freeze({ name: 'Unarmed', damage: 7, reach: 25, arc: 1.65, startup: 0.065, active: 0.08, recovery: 0.15, durability: 0, stagger: 0 }),
});

export const SPELLS = Object.freeze({
  fire: Object.freeze({ name: 'Fire', damage: 27, cost: 12, speed: 285, range: 270, color: '#fc9950', startup: 0.095, recovery: 0.18, stagger: 0.12, slow: 0 }),
  ice: Object.freeze({ name: 'Ice', damage: 15, cost: 9, speed: 225, range: 290, color: '#9cf5ef', startup: 0.11, recovery: 0.19, stagger: 0.035, slow: 2.8 }),
});

const FISTS = Object.freeze({ id: 'fists', kind: 'fist', durability: null });
const LOW_DURABILITY = 5;
const PLAYER_RADIUS = 9;
const BASE_SPEED = 133;
const DODGE = Object.freeze({ startup: 0, active: 0.19, recovery: 0.17, speed: 318 });
const FLASK = Object.freeze({ startup: 0.27, active: 0, recovery: 0.22 });

function stats(level) {
  return {
    maxHp: 100 + (level - 1) * 12,
    maxMana: 60 + (level - 1) * 7,
    xpNext: 60 + (level - 1) * 24,
  };
}

function damageFor(player, baseDamage) {
  return Math.round(baseDamage * (1 + (player.level - 1) * 0.13));
}

function usableWeapon(weapon) {
  return weapon && WEAPONS[weapon.kind] && weapon.durability > 0;
}

export function equipped(player) {
  const weapon = player.weapons[player.weaponIndex];
  return usableWeapon(weapon) ? weapon : FISTS;
}

export function createPlayer(x, y, saved = {}) {
  const level = Math.max(1, saved.level ?? 1);
  const { maxHp, maxMana, xpNext } = stats(level);
  const weapons = saved.weapons?.map((weapon) => ({ ...weapon })) ?? [];
  const index = saved.weaponIndex ?? 0;
  const spells = saved.spells?.filter((spell) => SPELLS[spell]) ?? [];

  return {
    x, y, radius: PLAYER_RADIUS,
    faceX: 0, faceY: -1,
    hp: Math.max(1, Math.min(maxHp, saved.hp ?? maxHp)), maxHp,
    mana: Math.max(0, Math.min(maxMana, saved.mana ?? maxMana)), maxMana,
    level, xp: Math.max(0, saved.xp ?? 0), xpNext,
    spells, spellIndex: Math.min(Math.max(0, saved.spellIndex ?? 0), Math.max(0, spells.length - 1)),
    weapons, weaponIndex: usableWeapon(weapons[index]) ? index : weapons.findIndex(usableWeapon),
    flasks: { health: saved.flasks?.health ?? 1, mana: saved.flasks?.mana ?? 0 },
    quick: saved.quick === 'mana' ? 'mana' : 'health',
    keys: [...(saved.keys ?? [])],
    runDistance: 0, moving: false, gaitWeight: 0, travelX: 0, travelY: -1,
    action: null, hurt: 0, invulnerable: 0, recoilX: 0, recoilY: 0,
    manaQuiet: 0, buffered: null,
  };
}

export function playerProgress(player) {
  return {
    hp: player.hp, mana: player.mana,
    level: player.level, xp: player.xp,
    spells: [...player.spells], spellIndex: player.spellIndex,
    weapons: player.weapons.map((weapon) => ({ ...weapon })), weaponIndex: player.weaponIndex,
    flasks: { ...player.flasks }, quick: player.quick,
    keys: [...player.keys],
  };
}

export function resetPlayer(game, x, y) {
  const player = game.player;
  Object.assign(player, {
    x, y, faceX: 0, faceY: -1,
    hp: player.maxHp, mana: player.maxMana,
    action: null, hurt: 0, invulnerable: 0.65, recoilX: 0, recoilY: 0,
    moving: false, runDistance: 0, gaitWeight: 0,
    manaQuiet: 0, buffered: null,
  });
  game.projectiles.length = 0;
  return player;
}

export function addItem(game, kind, id, durability) {
  const player = game.player;
  if (kind === 'health' || kind === 'mana') {
    player.flasks[kind] += 1;
    return true;
  }
  if (!WEAPONS[kind] || kind === 'fist') return false;
  const itemId = id ?? `${kind}-${player.weapons.length + 1}`;
  if (player.weapons.some((weapon) => weapon.id === itemId)) return false;
  const wasUnarmed = equipped(player) === FISTS;
  player.weapons.push({ id: itemId, kind, durability: durability ?? WEAPONS[kind].durability });
  if (wasUnarmed) player.weaponIndex = player.weapons.length - 1;
  return true;
}

export function learnSpell(game, spell) {
  const player = game.player;
  if (!SPELLS[spell] || player.spells.includes(spell)) return false;
  player.spells.push(spell);
  player.spellIndex = player.spells.length - 1;
  game.burst(player.x, player.y, SPELLS[spell].color, 12);
  return true;
}

export function addXP(game, amount) {
  const player = game.player;
  player.xp += Math.max(0, amount);
  while (player.xp >= player.xpNext) {
    player.xp -= player.xpNext;
    player.level += 1;
    Object.assign(player, stats(player.level));
    player.hp = Math.min(player.maxHp, player.hp + 27 + player.level);
    player.mana = Math.min(player.maxMana, player.mana + 18);
    game.burst(player.x, player.y, '#eab777', 20);
    game.emit('level-up', { level: player.level, x: player.x, y: player.y });
  }
}

export function hitPlayer(game, damage, source) {
  const player = game.player;
  if (player.hp <= 0 || player.invulnerable > 0 || damage <= 0) return false;
  player.hp = Math.max(0, player.hp - damage);
  player.hurt = 0.24;
  player.invulnerable = 0.63;
  player.manaQuiet = 0;
  player.action = null;
  player.buffered = null;
  const awayX = player.x - (source?.x ?? player.x + player.faceX);
  const awayY = player.y - (source?.y ?? player.y + player.faceY);
  const length = Math.hypot(awayX, awayY) || 1;
  player.recoilX = 121 * awayX / length;
  player.recoilY = 121 * awayY / length;
  game.burst(player.x, player.y, '#bd6b54', 8);
  game.emit('hurt', { damage, hp: player.hp, x: player.x, y: player.y });
  return true;
}

export function handPosition(player, side, facing = player) {
  const lateral = side === 'left' ? -1 : 1;
  return {
    x: player.x + facing.faceX * 9 - facing.faceY * lateral * 8,
    y: player.y + facing.faceY * 9 + facing.faceX * lateral * 8,
  };
}

function movePlayer(game, dx, dy) {
  const player = game.player;
  const distance = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(distance / 6));
  const startX = player.x;
  const startY = player.y;
  for (let step = 0; step < steps; step += 1) {
    const x = player.x + dx / steps;
    const y = player.y + dy / steps;
    if (!game.blocked(x, player.y, player.radius)) player.x = x;
    if (!game.blocked(player.x, y, player.radius)) player.y = y;
  }
  return Math.hypot(player.x - startX, player.y - startY);
}

function cycleWeapon(game) {
  const player = game.player;
  const current = player.weaponIndex;
  for (let step = 1; step <= player.weapons.length; step += 1) {
    const index = (current + step) % player.weapons.length;
    if (!usableWeapon(player.weapons[index])) continue;
    player.weaponIndex = index;
    if (index !== current) game.emit('weapon-select', { weapon: player.weapons[index].kind });
    return;
  }
}

function beginAction(player, kind, timing, fields = {}) {
  player.action = {
    kind, ...fields,
    faceX: player.faceX, faceY: player.faceY,
    elapsed: 0, startup: timing.startup, active: timing.active ?? 0, recovery: timing.recovery,
    duration: timing.startup + (timing.active ?? 0) + timing.recovery,
    fired: false, moving: false,
  };
}

function tryAction(game, code) {
  const player = game.player;
  if (code === 'Space') {
    beginAction(player, 'dodge', DODGE);
    player.invulnerable = Math.max(player.invulnerable, DODGE.active);
    game.emit('dodge', { x: player.x, y: player.y, surface: game.surfaceAt?.(player.x, player.y) });
  }
  if (code === 'KeyD') {
    const weapon = equipped(player);
    beginAction(player, 'melee', WEAPONS[weapon.kind], { weapon: weapon.kind, tool: weapon, struck: new Set(), worn: false });
    game.emit(`${weapon.kind}-swing`, { x: player.x, y: player.y });
  }
  if (code === 'KeyA') {
    const spell = player.spells[player.spellIndex];
    if (!spell) {
      game.emit('spell-empty', { reason: 'unlearned' });
      return;
    }
    const timing = SPELLS[spell];
    if (player.mana < timing.cost) {
      game.emit('spell-empty', { reason: 'mana' });
      return;
    }
    player.mana -= timing.cost;
    player.manaQuiet = 0;
    beginAction(player, 'cast', timing, { spell });
  }
  if (code === 'KeyS') {
    const flask = player.quick;
    if (player.flasks[flask] <= 0) {
      game.emit('flask-empty', { flask });
      return;
    }
    const full = flask === 'health' ? player.hp >= player.maxHp : player.mana >= player.maxMana;
    if (full) {
      game.emit('flask-full', { flask });
      return;
    }
    beginAction(player, 'flask', FLASK, { flask });
  }
}

// A strike travels from the weapon side across the facing direction.
// Both contact detection and the animated blade sample this same sweep.
export function swingOffset(action, elapsed = action.elapsed) {
  const t = Math.max(0, Math.min(1, (elapsed - action.startup) / action.active));
  const travel = t * t * (3 - 2 * t);
  return WEAPONS[action.weapon].arc * (.5 - travel);
}

function connectedSwing(game, action, previous) {
  const player = game.player;
  const data = WEAPONS[action.weapon];
  const start = swingOffset(action, previous);
  const end = swingOffset(action);
  const hand = handPosition(player, 'right', action);
  for (const enemy of game.enemies) {
    if (enemy.dead || enemy.hp <= 0 || action.struck.has(enemy)) continue;
    const dx = enemy.x - player.x;
    const dy = enemy.y - player.y;
    const distance = Math.hypot(dx, dy);
    if (distance > data.reach + (enemy.radius ?? 8)) continue;
    const offset = Math.atan2(dy * action.faceX - dx * action.faceY, dx * action.faceX + dy * action.faceY);
    const margin = Math.asin(Math.min(1, (enemy.radius ?? 8) / Math.max(distance, 1)));
    if (distance > 10 && (offset < end - margin || offset > start + margin)) continue;
    if (game.blocked(player.x + dx * 0.56, player.y + dy * 0.56, 1)) continue;
    action.struck.add(enemy);
    const result = game.hitEnemy(enemy, damageFor(player, data.damage), {
      kind: action.weapon, stagger: data.stagger, slow: 0, x: hand.x, y: hand.y,
    });
    if (result === false) continue;
    game.emit(`${action.weapon}-hit`, { x: enemy.x, y: enemy.y });
    game.burst(enemy.x, enemy.y, action.weapon === 'axe' ? '#e2a766' : '#dccdab', 6);
    if (action.tool === FISTS || action.worn) continue;
    action.worn = true;
    action.tool.durability = Math.max(0, action.tool.durability - 1);
    if (action.tool.durability === LOW_DURABILITY) {
      game.emit('weapon-low', { weapon: action.weapon, durability: action.tool.durability });
    }
    if (action.tool.durability === 0) {
      game.emit('weapon-break', { weapon: action.weapon, x: hand.x, y: hand.y });
      game.burst(hand.x, hand.y, '#ddd1b3', 11);
      cycleWeapon(game);
    }
  }
}

function releaseSpell(game, action) {
  const player = game.player;
  const spell = SPELLS[action.spell];
  const hand = handPosition(player, 'left', action);
  const origin = game.blocked(hand.x, hand.y, 3) ? player : hand;
  game.projectiles.push({
    x: origin.x, y: origin.y, kind: action.spell, radius: 4,
    vx: action.faceX * spell.speed, vy: action.faceY * spell.speed,
    life: spell.range / spell.speed, damage: damageFor(player, spell.damage),
  });
  game.burst(hand.x, hand.y - 17, spell.color, 9);
  game.emit(`${action.spell}-cast`, { x: hand.x, y: hand.y });
}

function drinkFlask(game, action) {
  const player = game.player;
  const flask = action.flask;
  if (player.flasks[flask] <= 0) return;
  player.flasks[flask] -= 1;
  if (flask === 'health') player.hp = Math.min(player.maxHp, player.hp + Math.ceil(player.maxHp * 0.46));
  if (flask === 'mana') player.mana = Math.min(player.maxMana, player.mana + Math.ceil(player.maxMana * 0.60));
  game.burst(player.x, player.y, flask === 'health' ? '#d88165' : '#86d6de', 12);
  game.emit(`flask-${flask}`, { x: player.x, y: player.y, remaining: player.flasks[flask] });
}

function updateProjectiles(game, dt) {
  for (let index = game.projectiles.length - 1; index >= 0; index -= 1) {
    const shot = game.projectiles[index];
    const spell = SPELLS[shot.kind];
    const travelTime = Math.min(shot.life, dt);
    const steps = Math.max(1, Math.ceil(spell.speed * travelTime / 5));
    shot.life -= dt;
    let impact = false;
    for (let step = 0; step < steps && !impact; step += 1) {
      shot.x += shot.vx * travelTime / steps;
      shot.y += shot.vy * travelTime / steps;
      impact = game.blocked(shot.x, shot.y, shot.radius);
      if (impact) break;
      const enemy = game.enemies.find((candidate) => !candidate.dead && candidate.hp > 0 &&
        Math.hypot(candidate.x - shot.x, candidate.y - shot.y) <= (candidate.radius ?? 8) + shot.radius);
      if (!enemy) continue;
      game.hitEnemy(enemy, shot.damage, { kind: shot.kind, slow: spell.slow, stagger: spell.stagger, x: shot.x, y: shot.y });
      impact = true;
    }
    if (impact) {
      game.burst(shot.x, shot.y - 17, spell.color, 10);
      game.emit(`${shot.kind}-hit`, { x: shot.x, y: shot.y });
    }
    if (impact || shot.life <= 0) game.projectiles.splice(index, 1);
  }
}

function updateAction(game, dt) {
  const player = game.player;
  const action = player.action;
  if (!action) return;
  const previous = action.elapsed;
  action.elapsed += dt;
  if (action.kind === 'melee' && action.elapsed >= action.startup && previous <= action.startup + action.active) {
    connectedSwing(game, action, previous);
  }
  if (!action.fired && action.elapsed >= action.startup) {
    action.fired = true;
    if (action.kind === 'cast') releaseSpell(game, action);
    if (action.kind === 'flask') drinkFlask(game, action);
  }
  if (action.elapsed >= action.duration) player.action = null;
}

const ACTION_KEYS = ['Space', 'KeyS', 'KeyA', 'KeyD'];

export function updatePlayer(game, dt, input) {
  const player = game.player;
  if (player.hp <= 0) return;
  player.hurt = Math.max(0, player.hurt - dt);
  player.invulnerable = Math.max(0, player.invulnerable - dt);
  player.manaQuiet += dt;
  if (player.manaQuiet > 6 && player.mana < 12 && player.spells.length > 0) {
    player.mana = Math.min(12, player.mana + dt * 2.5);
  }

  const horizontal = Number(input.held('ArrowRight')) - Number(input.held('ArrowLeft'));
  const vertical = Number(input.held('ArrowDown')) - Number(input.held('ArrowUp'));
  const length = Math.hypot(horizontal, vertical);
  const x = length ? horizontal / length : 0;
  const y = length ? vertical / length : 0;
  if (length && player.action?.kind !== 'dodge') {
    player.faceX = x;
    player.faceY = y;
  }
  if (input.pressed('KeyE')) cycleWeapon(game);
  if (input.pressed('KeyQ') && player.spells.length > 1) {
    player.spellIndex = (player.spellIndex + 1) % player.spells.length;
    game.emit('spell-select', { spell: player.spells[player.spellIndex] });
  }

  const want = ACTION_KEYS.find((code) => input.pressed(code));
  if (want) player.buffered = { code: want, time: 0.17 };
  if (!player.action && player.hurt <= 0.1 && player.buffered) {
    tryAction(game, player.buffered.code);
    player.buffered = null;
  }
  if (player.buffered) {
    player.buffered.time -= dt;
    if (player.buffered.time <= 0) player.buffered = null;
  }

  const action = player.action;
  const dashing = action?.kind === 'dodge' && action.elapsed < action.active;
  const knocked = player.hurt > 0.1;
  const startX = player.x, startY = player.y;
  let distance = 0;
  if (dashing) {
    distance = movePlayer(game, action.faceX * DODGE.speed * dt, action.faceY * DODGE.speed * dt);
  } else if (knocked) {
    distance = movePlayer(game, player.recoilX * dt, player.recoilY * dt);
    const drag = Math.pow(0.005, dt);
    player.recoilX *= drag;
    player.recoilY *= drag;
  } else if (length) {
    let speed = BASE_SPEED;
    if (action?.kind === 'dodge') speed *= 0.42;
    if (action?.kind === 'cast') speed *= 0.73;
    if (action?.kind === 'flask') speed *= 0.63;
    if (action?.kind === 'melee') speed *= action.weapon === 'axe' ? 0.54 : 0.75;
    distance = movePlayer(game, x * speed * dt, y * speed * dt);
  }
  player.moving = distance > 0.05;
  if (action) action.moving = player.moving;
  const striding = player.moving && !dashing && !knocked;
  player.gaitWeight = striding ? 1 : Math.max(0, player.gaitWeight - dt * 10);
  if (striding) {
    player.travelX = (player.x - startX) / distance;
    player.travelY = (player.y - startY) / distance;
    const halfStride = STRIDE / 2;
    const previous = Math.floor(player.runDistance / halfStride);
    player.runDistance += distance;
    const step = Math.floor(player.runDistance / halfStride);
    if (step > previous) {
      const mark = footfall(player, { x: player.travelX, y: player.travelY }, step % 2 ? -1 : 1, player.runDistance % halfStride);
      game.emit('step', { ...mark, surface: game.surfaceAt?.(mark.x, mark.y) ?? 'stone' });
    }
  }
  updateAction(game, dt);
  updateProjectiles(game, dt);
}
