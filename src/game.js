import { WORLDS, TILE, isSolid, tileAt } from './world.js';
import { STORY } from './story.js';
import {
  WEAPONS, SPELLS, createPlayer, updatePlayer, hitPlayer, addItem, addXP,
  learnSpell, resetPlayer, playerProgress,
} from './player.js';
import { spawnEnemy, updateEnemies, hitEnemy } from './enemies.js';
import { readSave, restoreJournal, writeSave } from './save.js';

const KEYS = ['copper', 'stone'];
const REST = { gateOpen: false, arenaLocked: false, copperTurn: false, stoneTurn: false, met: false, won: false };
const GAME_KEYS = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };

function distance(point, other) {
  return Math.hypot(point.x - other.x, point.y - other.y);
}

export class Game {
  constructor(audio) {
    this.audio = audio;
    this.saved = readSave();
    this.journal = {};
    this.time = 0;
    this.mode = 'title';
    this.selection = this.saved ? 1 : 0;
    this.dialogue = null;
    this.notice = null;
    this.target = null;
    this.enter('desert');
    this.opening = 0;
  }

  enter(scene, saved) {
    this.scene = scene;
    this.world = WORLDS[scene];
    this.flags = { ...REST, ...saved?.flags, arenaLocked: false };
    this.collected = new Set(saved?.collected);
    this.checkpoint = saved?.checkpoint || false;
    this.defeated = new Set(saved?.defeated);
    const position = saved?.position || this.world.spawn;
    this.player = createPlayer(position.x, position.y, saved?.progress);
    // Older milestones can be inside what is now the stone rim of a well or kiln.
    if (saved?.position && this.world.furnishings?.some(obj => distance(obj, position) < 52)
      && this.blocked(position.x, position.y, this.player.radius)) {
      const spots = [];
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        spots.push({ x: position.x + dx * TILE, y: position.y + dy * TILE });
      }
      spots.sort((a, b) => distance(a, position) - distance(b, position));
      Object.assign(this.player, spots.find(p => !this.blocked(p.x, p.y, this.player.radius)) || this.world.spawn);
    }
    // The first release equipped this same sword at the beginning of a journey.
    for (const weapon of this.player.weapons) this.collected.add(weapon.id);
    if (this.player.hp <= 0) this.player.hp = this.player.maxHp;
    this.enemies = this.world.enemies.filter((enemy) => !this.defeated.has(enemy.id)).map(spawnEnemy);
    this.boss = this.world.boss && !this.flags.won
      ? spawnEnemy({ id: 'jinn', kind: 'boss', ...this.world.boss }) : null;
    if (this.boss) this.enemies.push(this.boss);
    this.projectiles = [];
    this.particles = [];
    this.effects = [];
    this.footprints = [];
    this.cameraSnap = true;
    this.target = null;
    this.gateSequence = null;
    this.atMouth = false;
    this.frost = null;
    this.opening = null;
    this.victoryTime = this.flags.won ? 0 : null;
    this.music = scene === 'desert' ? 'desert' : this.flags.won ? 'victory' : 'dungeon';
  }

  start(saved = null) {
    this.saved = saved;
    this.journal = restoreJournal(saved);
    this.enter(saved?.scene || 'desert', saved);
    this.mode = 'play';
    this.dialogue = null;
    this.notice = null;
    this.deadTimer = 0;
    this.ending = Boolean(saved?.ending);
    if (!saved) {
      this.opening = 0;
      Object.assign(this.player, { faceX: Math.SQRT1_2, faceY: Math.SQRT1_2 });
      this.save();
    } else if (this.ending) {
      this.mode = 'complete';
      this.selection = 0;
    } else if (this.scene === 'desert' && !this.flags.met && !this.flags.awoke) {
      this.opening = 0;
      Object.assign(this.player, { faceX: Math.SQRT1_2, faceY: Math.SQRT1_2 });
    }
  }

  save(retry = false) {
    const position = retry || (this.flags.arenaLocked && !this.flags.won)
      ? this.world.checkpoint || this.world.spawn : this.player;
    const progress = playerProgress(this.player);
    if (retry) Object.assign(progress, { hp: this.player.maxHp, mana: this.player.maxMana });
    this.saved = {
      scene: this.scene,
      position: { x: position.x, y: position.y },
      flags: { ...this.flags, arenaLocked: false },
      collected: [...this.collected], defeated: retry ? [] : [...this.defeated],
      checkpoint: this.checkpoint,
      journal: { ...this.journal },
      progress, ending: Boolean(this.ending),
    };
    writeSave(this.saved);
  }

  emit(name, data = {}) {
    this.audio.emit(name, data);
    if (name === 'step' && this.scene === 'desert') {
      this.footprints.push({
        ...data, time: this.time, salt: data.surface === 'salt',
      });
      if (this.footprints.length > 24) this.footprints.shift();
    }
    if (['sword-hit', 'axe-hit', 'fist-hit', 'fire-hit', 'ice-hit', 'weapon-break'].includes(name)) {
      this.effects.push({ kind: name, x: data.x, y: data.y, age: 0 });
    }
    if (name === 'weapon-low') this.tell('Weapon condition is low');
    if (name === 'weapon-break') this.tell('Weapon broke · E to cycle equipment');
    if (name === 'level-up') this.tell(`Level ${this.player.level} · maximum health, mana and damage increased`);
    if (name === 'flask-empty') this.tell('That quick slot is empty');
    if (name === 'spell-empty') this.tell(data.reason === 'mana' ? 'Not enough mana' : 'Find an inscription to learn a spell');
    if (name === 'flask-full') this.tell('Already full');
  }

  tell(text, duration = 3.2) {
    this.notice = { text, duration };
  }

  blocked(x, y, radius = 0) {
    return [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [.7, .7], [.7, -.7], [-.7, .7], [-.7, -.7]]
      .some(([dx, dy]) => isSolid(this.world, x + dx * radius, y + dy * radius, this.flags));
  }

  surfaceAt(x, y) {
    if (this.scene === 'dungeon') return 'stone';
    return tileAt(this.world, x, y) === 's' ? 'salt' : 'sand';
  }

  burst(x, y, color, count = 8) {
    for (let i = 0; i < count; i++) {
      const direction = Math.random() * Math.PI * 2;
      const speed = 10 + Math.random() * 65;
      const life = .18 + Math.random() * .52;
      this.particles.push({ x, y, vx: Math.cos(direction) * speed, vy: Math.sin(direction) * speed, life, maxLife: life, color, size: 1 + Math.random() * 2 });
    }
  }

  hitEnemy(enemy, damage, options) {
    const struck = hitEnemy(this, enemy, damage, options);
    if (struck && enemy.dead && enemy.kind !== 'boss') this.defeated.add(enemy.id);
    return struck;
  }
  hitPlayer(damage, source) { return hitPlayer(this, damage, source); }
  addXP(amount) { addXP(this, amount); this.saveAfterFrame = true; }

  activeObjects() {
    return this.world.objects.filter((object) => !this.collected.has(object.id)
      && (object.type !== 'ending' || this.flags.won));
  }

  interactable() {
    return this.activeObjects()
      .filter((object) => object.type !== 'threshold' && object.type !== 'entrance' && (object.type !== 'landmark' || object.story))
      .map((object) => [object, distance(object, this.player)])
      .filter(([object, gap]) => gap < (object.type === 'gate' ? 58 : 36))
      .sort((a, b) => a[1] - b[1])[0]?.[0] || null;
  }

  speak(id, done) {
    const lines = STORY[id];
    if (!lines?.length) { done?.(); return; }
    this.dialogue = { id, lines, index: 0, done };
    this.rememberLine();
  }

  rememberLine() {
    const { id, index } = this.dialogue;
    const revealed = index + 1;
    if ((this.journal[id] ?? 0) >= revealed) return;
    this.journal[id] = revealed;
    // Keep discoveries across reloads without moving the last gameplay checkpoint.
    if (this.saved) {
      this.saved = { ...this.saved, journal: { ...this.journal } };
      writeSave(this.saved);
    }
  }

  advanceDialogue() {
    const dialogue = this.dialogue;
    if (++dialogue.index < dialogue.lines.length) {
      this.rememberLine();
      this.emit('dialogue');
      return;
    }
    this.dialogue = null;
    dialogue.done?.();
  }

  interact(object) {
    if (!object) return;
    const player = this.player;
    switch (object.type) {
      case 'npc':
        this.speak(this.flags.met ? 'oldmanAgain' : 'oldman', () => {
          this.flags.met = true;
          this.save();
        });
        break;
      case 'checkpoint':
        this.checkpoint = true;
        player.hp = player.maxHp;
        player.mana = player.maxMana;
        this.emit('checkpoint');
        this.burst(object.x, object.y, '#e5c992', 14);
        this.tell('Cistern checkpoint · health and mana restored');
        this.save();
        break;
      case 'inscription': {
        if (learnSpell(this, object.spell)) {
          this.emit(`learn-${object.spell}`);
          this.frost = { x: object.x, y: object.y, spell: object.spell, age: 0 };
          this.tell(`${SPELLS[object.spell].name} learned · A to cast · Q to select`, 4.5);
          this.save();
        }
        this.speak(object.story);
        break;
      }
      case 'item':
        if (addItem(this, object.item, object.id, object.durability) === false) break;
        this.collected.add(object.id);
        this.emit('pickup');
        this.tell(`${object.name} acquired`);
        this.save();
        break;
      case 'key':
        if (!player.keys.includes(object.key)) player.keys.push(object.key);
        this.collected.add(object.id);
        this.emit(`key-${object.key}`);
        this.tell(`${object.name} acquired`);
        this.save();
        break;
      case 'gate':
        this.turnGate();
        break;
      case 'shortcut':
        if (object.requires && !player.keys.includes(object.requires)) {
          this.tell(object.requires === 'stone' ? 'The stair gate needs the pale stone key' : 'The shaft hatch needs the copper key');
          break;
        }
        Object.assign(player, object.destination, { action: null });
        this.projectiles.length = 0;
        this.cameraSnap = true;
        this.emit('shortcut');
        if (object.story) this.speak(object.story);
        else this.tell(object.requires === 'stone' ? 'Eastern qanat' : 'Western kiln');
        this.save();
        break;
      case 'ending':
        this.finish();
        break;
      case 'landmark':
        this.speak(object.story);
        break;
    }
  }

  turnGate() {
    if (this.flags.gateOpen) return;
    const missingTurns = KEYS.filter((key) => this.player.keys.includes(key) && !this.flags[`${key}Turn`]);
    if (!missingTurns.length) {
      this.tell('One copper socket · one pale stone socket');
      return;
    }
    this.gateSequence = { keys: missingTurns, delay: 0 };
  }

  updateGate(dt) {
    const sequence = this.gateSequence;
    sequence.delay -= dt;
    if (sequence.delay > 0) return;
    if (sequence.keys.length) {
      const key = sequence.keys.shift();
      this.flags[`${key}Turn`] = true;
      this.emit(`turn-${key}`);
      sequence.delay = .72;
      if (this.flags.copperTurn && this.flags.stoneTurn) this.music = 'gate';
      return;
    }
    this.gateSequence = null;
    if (this.flags.copperTurn && this.flags.stoneTurn) {
      this.flags.gateOpen = true;
      this.emit('gate-open');
      this.speak('gate');
    } else {
      this.tell('The other socket is still empty');
    }
    this.save();
  }

  respawn() {
    const checkpoint = this.world.checkpoint || this.world.spawn;
    this.flags.arenaLocked = false;
    this.flags.won = false;
    this.defeated.clear();
    this.checkpoint = this.scene === 'dungeon';
    this.enemies = this.world.enemies.map(spawnEnemy);
    this.boss = this.world.boss ? spawnEnemy({ id: 'jinn', kind: 'boss', ...this.world.boss }) : null;
    if (this.boss) this.enemies.push(this.boss);
    this.particles.length = 0;
    this.projectiles.length = 0;
    this.effects.length = 0;
    this.deadTimer = 0;
    this.mode = 'play';
    resetPlayer(this, checkpoint.x, checkpoint.y);
    this.cameraSnap = true;
    this.music = this.scene;
    this.tell('Awake at the cistern · memories and keys carried forward', 4);
    this.emit('checkpoint');
    this.save();
  }

  finish() {
    if (this.dialogue || this.ending) return;
    this.speak('ending', () => {
      this.ending = true;
      this.mode = 'complete';
      this.selection = 0;
      this.save();
    });
  }

  update(dt, input) {
    this.time += dt;
    this.audio.update(this);
    if (this.mode === 'dead') {
      this.deadTimer += dt;
      if (this.deadTimer > 1.05 && (input.pressed('Enter') || input.pressed('KeyW'))) this.respawn();
      return;
    }
    if (this.mode !== 'play') { this.updateMenu(input); return; }
    if (this.notice && (this.notice.duration -= dt) <= 0) this.notice = null;
    for (const particle of this.particles) {
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const effect of this.effects) effect.age += dt;
    this.effects = this.effects.filter((effect) => effect.age < .42);
    if (this.frost && (this.frost.age += dt) > 1.1) this.frost = null;
    if (input.pressed('Escape')) { this.setMenu('pause'); return; }
    if (input.pressed('KeyJ')) { this.submenu('journal'); return; }
    if (this.dialogue) {
      if (input.pressed('KeyW') || input.pressed('Enter')) this.advanceDialogue();
      return;
    }
    if (this.opening !== null) {
      this.opening += dt;
      if (this.opening > 1.65) {
        this.opening = null;
        this.speak('opening', () => { this.flags.awoke = true; this.save(); });
      }
      return;
    }
    if (this.gateSequence) { this.updateGate(dt); return; }
    if (input.pressed('KeyI')) { this.setMenu('inventory'); return; }
    this.target = this.interactable();
    if (input.pressed('KeyW') && this.target) {
      this.interact(this.target);
      this.target = this.interactable();
      if (this.dialogue || this.gateSequence) return;
    }
    updatePlayer(this, dt, input);
    updateEnemies(this, dt);
    this.target = this.interactable();
    this.checkMilestones(dt);
    if (this.saveAfterFrame && this.mode !== 'dead') this.save();
    this.saveAfterFrame = false;
  }

  checkMilestones(dt) {
    const player = this.player;
    if (player.hp <= 0) {
      this.mode = 'dead';
      this.deadTimer = 0;
      this.music = 'fallen';
      this.emit('player-death');
      this.save(true);
      return;
    }
    if (this.scene === 'desert') {
      const mouth = this.world.objects.find(obj => obj.type === 'entrance');
      const atMouth = Math.abs(player.x - mouth.x) <= 23 && Math.abs(player.y - mouth.y) <= 22;
      if (atMouth && this.flags.met) {
        this.emit('threshold');
        this.enter('dungeon', { flags: this.flags, progress: playerProgress(player) });
        this.tell('Beneath the mountain', 3.5);
        this.save();
      } else if (atMouth && !this.atMouth) {
        this.tell('The old man is waiting at the foot of the mountain');
      }
      this.atMouth = atMouth;
      return;
    }
    if (!this.checkpoint && distance(player, this.world.checkpoint) < 56) {
      this.checkpoint = true;
      this.tell('Cistern checkpoint reached');
      this.emit('checkpoint');
      this.save();
    }
    const threshold = this.world.objects.find((object) => object.type === 'threshold');
    if (this.flags.gateOpen && !this.flags.arenaLocked && !this.flags.won && player.y < threshold.y
      && Math.abs(player.x - threshold.x) < TILE * 2) {
      this.flags.arenaLocked = true;
      this.emit('gate-close');
      this.music = 'boss';
      this.tell('دودزاد', 3);
    }
    if (this.boss?.dead && !this.flags.won) {
      this.flags.won = true;
      this.flags.arenaLocked = false;
      this.music = 'victory';
      this.victoryTime = 0;
      this.save();
    }
    if (this.victoryTime !== null) {
      this.victoryTime += dt;
      const carving = this.world.objects.find((object) => object.type === 'ending');
      if (this.victoryTime >= 1.7 && this.victoryTime - dt < 1.7) this.tell('A carving emerges in the northern wall', 6);
      if (this.victoryTime >= 1.7 && distance(player, carving) < 39) this.finish();
    }
  }

  setMenu(mode) {
    if (mode === 'title' && this.mode !== 'confirm') {
      this.enter('desert');
      this.opening = 0;
      this.dialogue = null;
      this.notice = null;
    }
    this.mode = mode;
    this.selection = mode === 'title' && this.saved ? 1 : 0;
  }

  updateMenu(input) {
    if (this.mode === 'journal') {
      if (input.pressed('Escape') || input.pressed('KeyJ')) this.setMenu(this.returnMenu);
      else if (input.pressed(GAME_KEYS.left)) this.turnJournal(-1);
      else if (input.pressed(GAME_KEYS.right)) this.turnJournal(1);
      return;
    }
    if (input.pressed('Escape')) {
      if (['settings', 'controls'].includes(this.mode)) this.setMenu(this.returnMenu);
      else if (this.mode === 'confirm') this.setMenu('title');
      else if (['pause', 'inventory'].includes(this.mode)) this.setMenu('play');
      return;
    }
    if (this.mode === 'inventory' && input.pressed('KeyI')) { this.setMenu('play'); return; }
    const rows = this.menuItems();
    const direction = Number(input.pressed(GAME_KEYS.down)) - Number(input.pressed(GAME_KEYS.up));
    if (direction && rows.length) {
      do { this.selection = (this.selection + direction + rows.length) % rows.length; } while (rows[this.selection].disabled);
      this.emit('menu');
    }
    const adjust = Number(input.pressed(GAME_KEYS.right)) - Number(input.pressed(GAME_KEYS.left));
    if (adjust) rows[this.selection]?.adjust?.(adjust);
    if (input.pressed('Enter')) this.activate(this.selection);
  }

  activate(index) {
    const row = this.menuItems()[index];
    if (!row || row.disabled) return;
    this.selection = index;
    this.emit('menu');
    row.run?.();
  }

  submenu(mode) {
    this.returnMenu = this.mode;
    this.setMenu(mode);
    if (mode === 'journal') this.selection = Math.max(0, Object.keys(this.journal).length - 1);
  }

  turnJournal(direction) {
    const index = this.selection + direction;
    if (index < 0 || index >= Object.keys(this.journal).length) return;
    this.selection = index;
    this.emit('menu');
  }

  menuItems() {
    const row = (label, run, detail = '') => ({ label, run, detail });
    const settings = () => this.submenu('settings');
    const controls = () => this.submenu('controls');
    const player = this.player;
    if (this.mode === 'title') return [
      row('New game', () => this.saved ? this.setMenu('confirm') : this.start()),
      { ...row('Continue', () => this.start(this.saved), this.saved?.scene === 'dungeon' ? 'Beneath the mountain' : 'The salt desert'), disabled: !this.saved },
      row('Audio', settings), row('Controls', controls),
    ];
    if (this.mode === 'confirm') return [row('Keep current journey', () => this.setMenu('title')), row('Start a new game', () => this.start())];
    if (this.mode === 'pause') return [
      row('Resume', () => this.setMenu('play')), row('Inventory', () => this.setMenu('inventory')),
      row('Audio', settings), row('Controls', controls), row('Journal', () => this.submenu('journal')),
      row('Main menu', () => this.setMenu('title')),
    ];
    if (this.mode === 'controls') return [row('Back', () => this.setMenu(this.returnMenu))];
    if (this.mode === 'settings') {
      const audio = this.audio;
      const volume = (label, key) => {
        const adjust = (direction) => audio.set(key, Math.min(1, Math.max(0, Math.round((audio.settings[key] + direction * .1) * 10) / 10)));
        return { ...row(label, () => adjust(audio.settings[key] >= 1 ? -10 : 1), `${Math.round(audio.settings[key] * 100)}%`), adjust };
      };
      return [row('Mute', () => audio.set('muted', !audio.settings.muted), audio.settings.muted ? 'On' : 'Off'),
        volume('Music volume', 'music'), volume('Effects volume', 'effects'), row('Back', () => this.setMenu(this.returnMenu))];
    }
    if (this.mode === 'inventory') {
      const weapons = player.weapons.map((weapon, index) => {
        const data = WEAPONS[weapon.kind];
        const detail = `${data.damage} DMG · ${data.reach} REACH · ${data.startup.toFixed(2)}s WINDUP · ${data.recovery.toFixed(2)}s RECOVERY · ${weapon.durability}/${data.durability} CONDITION`;
        return { ...row(`${player.weaponIndex === index ? '● ' : ''}${data.name}`, () => {
          player.weaponIndex = index; this.emit('weapon-select'); this.save();
        }, detail), icon: weapon.kind, disabled: weapon.durability <= 0 };
      });
      const flasks = ['health', 'mana'].map((key) => ({ icon: key, ...row(`${player.quick === key ? '● ' : ''}${key === 'health' ? 'Health' : 'Mana'} flask`, () => {
        player.quick = key; this.save();
      }, `×${player.flasks[key]}`) }));
      return [...flasks, ...weapons, row('Back to game', () => this.setMenu('play'))];
    }
    if (this.mode === 'complete') return [
      row('Main menu', () => this.setMenu('title')), row('Journal', () => this.submenu('journal')),
    ];
    return [];
  }
}
