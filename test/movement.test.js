import assert from 'node:assert/strict';
import test from 'node:test';
import { Game } from '../src/game.js';
import { STRIDE, runningFoot } from '../src/gait.js';
import { TILE } from '../src/world.js';

const arrows = { held: key => key === 'ArrowUp', pressed: () => false };
const find = (game, id) => game.world.objects.find(object => object.id === id);
const at = (game, object) => Object.assign(game.player, { x: object.x, y: object.y });
const make = () => new Game({ emit() {}, update() {} });

test('both soles stay fixed in world space throughout their stance', () => {
  for (const side of [-1, 1]) {
    const start = side === 1 ? 0 : STRIDE / 2;
    const heel = start + runningFoot(start, side).forward;
    for (let distance = start; distance <= start + STRIDE * .41; distance += .25) {
      const foot = runningFoot(distance, side);
      assert.equal(foot.height, 0);
      assert.ok(Math.abs(distance + foot.forward - heel) < .000001);
    }
    assert.ok(runningFoot(start + STRIDE * .65, side).height > 6);
  }
});

test('walking through the fissure enters once, after the elder, without an interact press', () => {
  const game = make();
  game.start();
  game.opening = null;
  const mouth = find(game, 'mountain');
  at(game, mouth);
  game.update(1 / 60, arrows);
  assert.equal(game.scene, 'desert');
  assert.notEqual(game.interactable()?.type, 'entrance');
  assert.match(game.notice.text, /old man/);
  game.flags.met = true;
  game.player.y = mouth.y + TILE;
  for (let frame = 0; frame < 20 && game.scene === 'desert'; frame++) game.update(1 / 60, arrows);
  assert.equal(game.scene, 'dungeon');
  assert.equal(game.saved.scene, 'dungeon');
  assert.deepEqual(game.saved.position, game.world.spawn);
});

test('the cistern stairs and shaft are gated, traversable both ways, and survive Continue', () => {
  for (const [hub, far, key] of [['right-return', 'water-return', 'stone'], ['left-return', 'kiln-return', 'copper']]) {
    const game = make();
    game.start({ scene: 'dungeon', progress: {} });
    const entrance = find(game, hub);
    at(game, entrance);
    game.interact(game.interactable());
    assert.equal(game.player.y, entrance.y);
    game.interact(find(game, key === 'stone' ? 'stone-key' : 'copper-key'));
    game.start(structuredClone(game.saved));
    game.interact(game.interactable());
    assert.deepEqual({ x: game.player.x, y: game.player.y }, entrance.destination);
    assert.equal(game.blocked(game.player.x, game.player.y, game.player.radius), false);
    at(game, find(game, far));
    game.interact(game.interactable());
    assert.deepEqual({ x: game.player.x, y: game.player.y }, find(game, far).destination);
  }
});

test('old saves inside stonework and respawns at the brazier land on walkable floor', () => {
  const game = make();
  game.enter('dungeon');
  for (const prop of game.world.furnishings) {
    game.start({ scene: 'dungeon', progress: {}, position: { x: prop.x, y: prop.y } });
    assert.equal(game.blocked(prop.x, prop.y, game.player.radius), true);
    assert.equal(game.blocked(game.player.x, game.player.y, game.player.radius), false, prop.id);
  }
  game.respawn();
  assert.equal(game.blocked(game.player.x, game.player.y, game.player.radius), false);
});
