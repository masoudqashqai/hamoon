const USED = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape',
  'KeyA', 'KeyQ', 'KeyD', 'KeyE', 'KeyW', 'KeyS', 'KeyI', 'KeyJ', 'Space',
]);

export function attachInput(onGesture, onBlur) {
  const held = new Set();
  const pressed = new Set();
  const clear = () => {
    held.clear();
    pressed.clear();
  };
  const blur = () => { clear(); onBlur(); };
  window.addEventListener('keydown', (event) => {
    if (!USED.has(event.code) || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    onGesture();
    if (!event.repeat && !held.has(event.code)) pressed.add(event.code);
    held.add(event.code);
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('pointerdown', onGesture);
  window.addEventListener('blur', blur);
  document.addEventListener('visibilitychange', () => { if (document.hidden) blur(); });
  return {
    held: (code) => held.has(code),
    pressed: (code) => pressed.has(code),
    endFrame: () => pressed.clear(),
    clear,
  };
}
