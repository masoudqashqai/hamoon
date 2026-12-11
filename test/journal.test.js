import assert from 'node:assert/strict';
import test from 'node:test';
import { Game } from '../src/game.js';
import { restoreJournal } from '../src/save.js';
import { JOURNAL_TITLES, STORY } from '../src/story.js';

const audio = { emit() {}, update() {} };
const find = (game, id) => game.world.objects.find(object => object.id === id);

test('only revealed lines enter the journal and rereading keeps their order', () => {
  const game = new Game(audio);
  game.start();
  const checkpoint = { ...game.saved.position };
  game.player.x += 32;
  game.interact(find(game, 'old-man'));
  game.advanceDialogue();
  assert.deepEqual(game.saved.journal, { oldman: 2 });
  assert.deepEqual(game.saved.position, checkpoint);
  assert.equal(game.saved.flags.met, false);

  game.start(structuredClone(game.saved));
  game.interact(find(game, 'salt-ridge'));
  game.advanceDialogue();
  game.interact(find(game, 'old-man'));
  assert.equal(game.journal.oldman, 2);
  while (game.dialogue) game.advanceDialogue();
  assert.deepEqual(Object.keys(game.journal), ['oldman', 'saltRidge']);
  assert.equal(game.saved.journal.oldman, STORY.oldman.length);
  assert.ok(game.saved.flags.met);
});

test('the journal travels into the mountain, through death and Continue, and resets on New game', () => {
  const game = new Game(audio);
  game.start();
  game.interact(find(game, 'old-man'));
  while (game.dialogue) game.advanceDialogue();
  Object.assign(game.player, { x: find(game, 'mountain').x, y: find(game, 'mountain').y });
  game.checkMilestones(1 / 60);
  game.interact(find(game, 'fire-inscription'));
  game.advanceDialogue();
  game.advanceDialogue();
  const discovered = { oldman: STORY.oldman.length, fire: STORY.fire.length };
  game.player.hp = 0;
  game.checkMilestones(1 / 60);
  assert.equal(game.mode, 'dead');
  assert.deepEqual(game.saved.journal, discovered);
  game.respawn();
  game.start(structuredClone(game.saved));
  assert.equal(game.scene, 'dungeon');
  assert.deepEqual(game.journal, discovered);
  game.start();
  assert.deepEqual(game.saved.journal, {});
});

test('older saves recover only known milestones and saved entries match the available text', () => {
  assert.deepEqual(restoreJournal({
    flags: { met: true, gateOpen: true }, progress: { spells: ['ice', 'fire'] }, ending: true,
  }), { opening: 1, oldman: STORY.oldman.length, ice: 1, fire: 1, gate: 1, ending: STORY.ending.length });
  assert.deepEqual(restoreJournal({ flags: {}, progress: {} }), {});
  assert.deepEqual(restoreJournal({ journal: { oldman: 300, fire: 0, missing: 1, ending: -1 } }),
    { oldman: STORY.oldman.length });
  assert.deepEqual(Object.keys(JOURNAL_TITLES).sort(), Object.keys(STORY).sort());
});
