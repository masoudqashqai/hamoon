const SLOT = 'hamoon.save.v1';
const VERSION = 1;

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
