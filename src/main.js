import '@fontsource/vazirmatn/arabic-400.css';
import '@fontsource/cinzel/latin-600.css';
import './style.css';
import { artReady } from './art.js';
import { Game } from './game.js';
import { attachInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer } from './render.js';
import { createInterface } from './ui.js';

const audio = createAudio();
const game = new Game(audio);
const input = attachInput(() => audio.unlock(), () => {
  if (game.mode === 'play') game.setMenu('pause');
});
const render = createRenderer(document.querySelector('#view'));
const renderInterface = createInterface(document.querySelector('#interface'), game);

let last = performance.now();
function frame(now) {
  const dt = Math.min(.1, Math.max(0, (now - last) / 1000));
  last = now;
  const steps = Math.max(1, Math.ceil(dt * 30));
  for (let i = 0; i < steps; i++) {
    game.update(dt / steps, input);
    input.endFrame();
  }
  render(game, dt);
  renderInterface();
  requestAnimationFrame(frame);
}
artReady.then(() => {
  last = performance.now();
  requestAnimationFrame(frame);
}).catch(() => {
  const panel = document.querySelector('#interface');
  panel.className = 'load-error';
  panel.textContent = 'The game artwork could not be loaded. ';
  const retry = document.createElement('button');
  retry.textContent = 'Retry';
  retry.onclick = () => location.reload();
  panel.append(retry);
});
