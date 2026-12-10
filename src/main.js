import '@fontsource/vazirmatn/arabic-400.css';
import './style.css';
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
  const dt = Math.min(1 / 30, (now - last) / 1000);
  last = now;
  game.update(dt, input);
  input.endFrame();
  render(game, dt);
  renderInterface();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
