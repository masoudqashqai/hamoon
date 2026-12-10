const CREATURES = {
  skeleton: { hp: 51, radius: 11, xp: 27, speed: 63, notice: 151, reach: 43, range: 48, angle: 0.9, windup: 0.61, recovery: 0.68, damage: 17, color: '#b8af97' },
  snake: { hp: 35, radius: 9, xp: 22, speed: 86, notice: 145, reach: 66, range: 87, width: 10, windup: 0.54, recovery: 0.8, damage: 14, color: '#ba945f' },
  bat: { hp: 30, radius: 9, xp: 19, speed: 111, notice: 174, reach: 66, range: 105, width: 13, windup: 0.48, recovery: 0.97, damage: 12, color: '#7d6580' },
  spider: { hp: 44, radius: 11, xp: 29, speed: 81, notice: 153, reach: 74, range: 92, width: 13, windup: 0.68, recovery: 0.77, damage: 17, color: '#856d82' },
  scorpion: { hp: 57, radius: 12, xp: 36, speed: 68, notice: 151, reach: 46, range: 54, angle: 0.62, windup: 0.78, recovery: 0.94, damage: 23, color: '#cb9866' },
  rat: { hp: 23, radius: 8, xp: 17, speed: 108, notice: 131, reach: 39, range: 50, width: 10, windup: 0.41, recovery: 0.82, damage: 9, color: '#a18474' },
  boss: { hp: 335, radius: 22, xp: 160, speed: 71, color: '#a17d77' },
}

const BOSS_MOVES = {
  sweep: { shape: 'fan', reach: 95, range: 104, angle: 1.24, windup: 0.98, duration: 0.26, recovery: 0.94, damage: 26 },
  rush: { shape: 'line', reach: 205, range: 233, width: 23, windup: 0.87, duration: 0.48, recovery: 1.22, damage: 30 },
  slam: { shape: 'circle', reach: 111, range: 54, windup: 1.14, duration: 0.36, recovery: 1.65, damage: 35 },
}
const BOSS_PATTERN = ['sweep', 'rush', 'slam', 'sweep', 'slam', 'rush']
const PLAYER_RADIUS = 9

export function spawnEnemy({ id, kind, x, y }) {
  const stats = CREATURES[kind]
  if (!stats) throw new Error(`Unknown creature: ${kind}`)
  return {
    id, kind, x, y,
    homeX: x,
    homeY: y,
    hp: stats.hp,
    maxHp: stats.hp,
    radius: stats.radius,
    stats,
    dead: false,
    awake: false,
    phase: 'idle',
    phaseTime: 0,
    phaseDuration: 0,
    faceX: 0,
    faceY: 1,
    aimX: 0,
    aimY: 1,
    attackKind: null,
    attackStep: 0,
    tellShape: null,
    tellRange: 0,
    tellAngle: 0,
    tellWidth: 0,
    targetX: x,
    targetY: y,
    attackOriginX: x,
    attackOriginY: y,
    attackHit: false,
    hurt: 0,
    slow: 0,
    staggerLock: 0,
    stride: 0,
    side: (Math.round(x + y + x / 32) & 1) ? 1 : -1,
  }
}

function setPhase(enemy, phase, seconds = 0) {
  enemy.phase = phase
  enemy.phaseTime = seconds
  enemy.phaseDuration = seconds
}

function angleTo(enemy, x, y) {
  if (Math.hypot(x - enemy.x, y - enemy.y) < 0.01) {
    return Math.atan2(enemy.faceY, enemy.faceX)
  }
  return Math.atan2(y - enemy.y, x - enemy.x)
}

function face(enemy, angle) {
  enemy.faceX = Math.cos(angle)
  enemy.faceY = Math.sin(angle)
}

function pathLength(game, x, y, dx, dy, range, radius) {
  const divisions = Math.max(1, Math.ceil(range / 7))
  for (let part = 1; part <= divisions; part++) {
    const distance = range * part / divisions
    if (game.blocked(x + dx * distance, y + dy * distance, radius)) {
      return range * (part - 1) / divisions
    }
  }
  return range
}

function visible(game, enemy, target) {
  const distance = Math.hypot(target.x - enemy.x, target.y - enemy.y)
  const angle = angleTo(enemy, target.x, target.y)
  return pathLength(game, enemy.x, enemy.y, Math.cos(angle), Math.sin(angle), distance, 2) === distance
}

function changePosition(enemy, x, y) {
  enemy.stride += Math.hypot(x - enemy.x, y - enemy.y)
  enemy.x = x
  enemy.y = y
}

function steer(game, enemy, angle, distance) {
  for (const turn of [0, 0.57 * enemy.side, -0.57 * enemy.side, 1.16 * enemy.side, -1.16 * enemy.side, 1.65 * enemy.side]) {
    const direction = angle + turn
    const x = enemy.x + Math.cos(direction) * distance
    const y = enemy.y + Math.sin(direction) * distance
    if (game.blocked(x, y, enemy.radius)) continue
    changePosition(enemy, x, y)
    face(enemy, direction)
    return true
  }
  return false
}

function approach(game, enemy, dt, x, y) {
  let angle = angleTo(enemy, x, y)
  const distance = Math.hypot(x - enemy.x, y - enemy.y)
  const factor = enemy.slow > 0 ? 0.62 : 1

  if (enemy.kind === 'spider') {
    // When close to masonry, the spider uses it as cover before committing.
    const wallAngle = angle + enemy.side * 1.1
    if (game.blocked(enemy.x + Math.cos(wallAngle) * 29, enemy.y + Math.sin(wallAngle) * 29, 2)) {
      angle += enemy.side * 0.43
    }
  } else if (enemy.kind === 'rat' && distance > 37) {
    angle += Math.sin(game.time * 7 + enemy.homeX) * 0.61
  } else if (enemy.kind === 'bat' && distance > 55) {
    angle += Math.sin(game.time * 5 + enemy.homeY) * 0.41
  }

  steer(game, enemy, angle, Math.min(distance, enemy.stats.speed * factor * dt))
}

function beginWindup(game, enemy, kind, move) {
  const player = game.player
  face(enemy, angleTo(enemy, player.x, player.y))
  enemy.aimX = enemy.faceX
  enemy.aimY = enemy.faceY
  enemy.attackKind = kind
  enemy.attackOriginX = enemy.x
  enemy.attackOriginY = enemy.y
  enemy.targetX = player.x
  enemy.targetY = player.y
  enemy.tellShape = move.shape ?? (move.angle ? 'fan' : 'line')
  enemy.tellRange = move.range
  enemy.tellAngle = move.angle ?? 0
  enemy.tellWidth = move.width ?? 0
  enemy.attackHit = false
  if (enemy.tellShape === 'line') {
    enemy.tellRange = pathLength(
      game, enemy.x, enemy.y, enemy.aimX, enemy.aimY, move.range, enemy.radius,
    )
  }
  setPhase(enemy, 'windup', move.windup)
  const event = enemy.kind === 'boss' ? 'boss-windup' : `creature-${enemy.kind}-windup`
  game.emit(event, { x: enemy.x, y: enemy.y, attackKind: kind })
}

function projectedDistance(px, py, vx, vy, maximum) {
  return Math.max(0, Math.min(maximum, px * vx + py * vy))
}

function attackContains(enemy, player, previousX, previousY) {
  if (enemy.tellShape === 'circle') {
    return Math.hypot(player.x - enemy.targetX, player.y - enemy.targetY) <= enemy.tellRange + PLAYER_RADIUS
  }
  const px = player.x - previousX
  const py = player.y - previousY
  if (enemy.tellShape === 'line') {
    const moved = Math.hypot(enemy.x - previousX, enemy.y - previousY)
    const along = projectedDistance(px, py, enemy.aimX, enemy.aimY, moved)
    return Math.hypot(px - along * enemy.aimX, py - along * enemy.aimY) <= enemy.tellWidth + PLAYER_RADIUS
  }
  const distance = Math.hypot(px, py)
  if (distance <= PLAYER_RADIUS) return true
  if (distance > enemy.tellRange + PLAYER_RADIUS) return false
  return (px * enemy.aimX + py * enemy.aimY) / distance >= Math.cos(enemy.tellAngle)
}

function beginAttack(game, enemy, move) {
  const duration = move.duration ?? (enemy.tellShape === 'line' ? 0.34 : 0.21)
  setPhase(enemy, 'attack', duration)
  const event = enemy.kind === 'boss' ? 'boss-attack' : `creature-${enemy.kind}-attack`
  game.emit(event, { x: enemy.x, y: enemy.y, attackKind: enemy.attackKind })
  if (enemy.kind === 'boss' && enemy.tellShape === 'circle') {
    game.burst(enemy.targetX, enemy.targetY, '#b8997e', 18)
  }
}

function activeAttack(game, enemy, move) {
  const x = enemy.x
  const y = enemy.y
  if (enemy.tellShape === 'line') {
    const elapsed = 1 - enemy.phaseTime / enemy.phaseDuration
    const traveled = Math.hypot(x - enemy.attackOriginX, y - enemy.attackOriginY)
    const remaining = Math.max(0, enemy.tellRange * elapsed - traveled)
    const step = pathLength(game, x, y, enemy.aimX, enemy.aimY, remaining, enemy.radius)
    changePosition(enemy, x + step * enemy.aimX, y + step * enemy.aimY)
  }
  if (!enemy.attackHit && attackContains(enemy, game.player, x, y)) {
    if (enemy.tellShape === 'line' || visible(game, enemy, game.player)) {
      enemy.attackHit = true
      game.hitPlayer(move.damage, enemy)
    }
  }
  if (enemy.phaseTime <= 0) {
    const iceWindow = enemy.kind === 'boss' && enemy.slow > 0 ? 0.29 : 0
    setPhase(enemy, 'recover', move.recovery + iceWindow)
  }
}

function recoverMovement(game, enemy, dt) {
  if (enemy.kind === 'bat') {
    // Leave the flight path in a shallow arc, then close for the next sweep.
    const angle = Math.atan2(enemy.aimY, enemy.aimX) + enemy.side * (2.7 - 2.2 * enemy.phaseTime)
    steer(game, enemy, angle, 48 * dt)
  } else if (enemy.kind === 'rat') {
    const away = angleTo(enemy, game.player.x, game.player.y) + Math.PI + enemy.side * 0.6
    steer(game, enemy, away, 65 * dt)
  }
}

function updateCreature(game, enemy, dt, distance) {
  const stats = enemy.stats
  switch (enemy.phase) {
    case 'windup':
      if (enemy.phaseTime <= 0) beginAttack(game, enemy, stats)
      return
    case 'attack':
      activeAttack(game, enemy, stats)
      return
    case 'recover':
      recoverMovement(game, enemy, dt)
      if (enemy.phaseTime <= 0) setPhase(enemy, 'hunt')
      return
    case 'stagger':
      if (enemy.phaseTime <= 0) setPhase(enemy, 'hunt')
      return
    case 'alert':
      if (enemy.phaseTime <= 0) setPhase(enemy, 'hunt')
      return
  }

  const player = game.player
  if (!enemy.awake) {
    if (distance > stats.notice || !visible(game, enemy, player)) {
      if (Math.hypot(enemy.x - enemy.homeX, enemy.y - enemy.homeY) > 5) {
        approach(game, enemy, dt, enemy.homeX, enemy.homeY)
      }
      return
    }
    enemy.awake = true
    if (enemy.kind === 'rat' || enemy.kind === 'bat') {
      setPhase(enemy, 'alert', enemy.kind === 'rat' ? 0.38 : 0.25)
      game.emit(`creature-${enemy.kind}-windup`, { x: enemy.x, y: enemy.y, alert: true })
      return
    }
    setPhase(enemy, 'hunt')
  }
  const distanceFromHome = Math.hypot(player.x - enemy.homeX, player.y - enemy.homeY)
  if (distanceFromHome > stats.notice + 127 && distance > 95) {
    enemy.awake = false
    setPhase(enemy, 'idle')
    return
  }
  if (distance <= stats.reach && visible(game, enemy, player)) {
    beginWindup(game, enemy, enemy.kind, stats)
  } else {
    approach(game, enemy, dt, player.x, player.y)
  }
}

function updateBoss(game, enemy, dt, distance) {
  if (!game.flags.arenaLocked) return
  if (!enemy.awake) {
    enemy.awake = true
    setPhase(enemy, 'emerge', 1.15)
    game.emit('boss-breath', { x: enemy.x, y: enemy.y })
    return
  }
  if (enemy.phase === 'emerge' || enemy.phase === 'recover') {
    if (enemy.phaseTime > 0) return
    setPhase(enemy, 'hunt')
  }
  if (enemy.phase === 'windup') {
    if (enemy.phaseTime <= 0) beginAttack(game, enemy, BOSS_MOVES[enemy.attackKind])
    return
  }
  if (enemy.phase === 'attack') {
    activeAttack(game, enemy, BOSS_MOVES[enemy.attackKind])
    return
  }
  const player = game.player
  let kind = BOSS_PATTERN[enemy.attackStep % BOSS_PATTERN.length]
  if (kind === 'rush' && distance < 55) kind = 'slam'
  const move = BOSS_MOVES[kind]
  if (distance <= move.reach && visible(game, enemy, player)) {
    enemy.attackStep++
    beginWindup(game, enemy, kind, move)
  } else {
    approach(game, enemy, dt, player.x, player.y)
  }
}

function tickEnemy(game, enemy, dt) {
  if (enemy.dead || game.player.hp <= 0) return
  enemy.hurt = Math.max(0, enemy.hurt - dt)
  enemy.slow = Math.max(0, enemy.slow - dt)
  enemy.staggerLock = Math.max(0, enemy.staggerLock - dt)
  const slowTime = enemy.kind === 'boss' ? 0.9 : 0.79
  enemy.phaseTime = Math.max(0, enemy.phaseTime - dt * (enemy.slow > 0 ? slowTime : 1))

  const distance = Math.hypot(enemy.x - game.player.x, enemy.y - game.player.y)
  if (enemy.kind === 'boss') updateBoss(game, enemy, dt, distance)
  else updateCreature(game, enemy, dt, distance)
}

export function updateEnemies(game, dt) {
  let bossInEncounterList = false
  for (const enemy of game.enemies) {
    tickEnemy(game, enemy, dt)
    if (game.boss === enemy) bossInEncounterList = true
  }
  if (game.boss && !bossInEncounterList) tickEnemy(game, game.boss, dt)
}

export function hitEnemy(game, enemy, damage, options = {}) {
  const boss = enemy.kind === 'boss'
  if (enemy.dead || (boss && !game.flags.arenaLocked)) return false
  const power = boss && enemy.phase !== 'recover' ? 0.59 : 1
  enemy.hp = Math.max(0, enemy.hp - Math.max(1, Math.round(damage * power)))
  enemy.hurt = 0.16
  if (options.slow) {
    const seconds = Number(options.slow)
    enemy.slow = Math.max(enemy.slow, boss ? seconds * 0.75 : seconds)
  }
  if (enemy.hp === 0) {
    enemy.dead = true
    setPhase(enemy, 'dead')
    game.burst(enemy.x, enemy.y, enemy.stats.color, boss ? 46 : 13)
    game.emit(boss ? 'boss-death' : 'enemy-death', { x: enemy.x, y: enemy.y, kind: enemy.kind })
    game.addXP(enemy.stats.xp)
    return true
  }

  if (!boss && options.stagger && enemy.staggerLock <= 0 && enemy.phase !== 'attack') {
    const seconds = typeof options.stagger === 'number' ? options.stagger : 0.25
    setPhase(enemy, 'stagger', seconds + (enemy.kind === 'skeleton' ? 0.09 : 0))
    enemy.staggerLock = 1.08
  }
  if (!boss) enemy.awake = true
  game.burst(enemy.x, enemy.y - 5, enemy.stats.color, 4)
  return true
}
