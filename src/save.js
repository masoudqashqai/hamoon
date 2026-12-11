import { STORY } from './story.js';

const SLOT = 'hamoon.save.v1';
const VERSION = 1;

export function restoreJournal(saved) {
  const journal = {};
  if (!saved) return journal;
  if (saved.journal) {
    for (const [id, count] of Object.entries(saved.journal)) {
      if (Object.hasOwn(STORY, id) && Number.isInteger(count) && count > 0) {
        journal[id] = Math.min(count, STORY[id].length);
      }
    }
    return journal;
  }

  // Earlier saves identify completed conversations and the first line of learned inscriptions.
  if (saved.flags?.awoke || saved.flags?.met) journal.opening = STORY.opening.length;
  if (saved.flags?.met) journal.oldman = STORY.oldman.length;
  for (const spell of saved.progress?.spells ?? []) {
    if (spell === 'fire' || spell === 'ice') journal[spell] = 1;
  }
  if (saved.flags?.gateOpen) journal.gate = 1;
  if (saved.ending) journal.ending = STORY.ending.length;
  return journal;
}

export function readSave() {
  try {
    const data = JSON.parse(localStorage.getItem(SLOT));
    return data?.version === VERSION && data.progress && ['desert', 'dungeon'].includes(data.scene)
      ? data : null;
  } catch {
    return null;
  }
}

export function writeSave(data) {
  try {
    localStorage.setItem(SLOT, JSON.stringify({ ...data, version: VERSION }));
    return true;
  } catch {
    return false;
  }
}
