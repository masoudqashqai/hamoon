import { JOURNAL_TITLES, STORY } from './story.js';
import { equipped, SPELLS, WEAPONS } from './player.js';

import { itemIcon } from './art.js';
import { version } from '../package.json';

const CONTROLS = [
  [['↑', '←', '↓', '→'], 'Move and aim'], [['Space'], 'Dodge'],
  [['D'], 'Strike'], [['E'], 'Switch weapon'],
  [['A'], 'Cast'], [['Q'], 'Switch spell'],
  [['W'], 'Interact'], [['S'], 'Use flask'],
  [['I'], 'Inventory'], [['J'], 'Journal'], [['Esc'], 'Pause or back'],
  [['↑', '↓'], 'Select'], [['Enter'], 'Confirm'],
];

const TITLES = {
  pause: 'Paused', settings: 'Audio', controls: 'Controls', inventory: 'Inventory',
  confirm: 'Begin again?', complete: 'The carving',
};

function command(keys, label) {
  return `<div class="binding"><span>${keys.map((key) => `<kbd>${key}</kbd>`).join('')}</span><span>${label}</span></div>`;
}

function element(tag, className, content) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (content !== undefined) node.textContent = content;
  return node;
}

function drawJournal(panel, game) {
  const entries = Object.keys(game.journal);
  const id = entries[game.selection];
  const header = element('header', 'journal-header');
  header.append(element('h2', '', 'Journal'));
  if (id) header.append(element('span', 'journal-count', `${game.selection + 1} / ${entries.length}`));
  const page = element('article', 'journal-page');
  page.tabIndex = 0;
  if (id) {
    page.lang = 'fa';
    page.dir = 'rtl';
    const title = element('h3', '', JOURNAL_TITLES[id]);
    title.id = 'journal-title';
    page.setAttribute('aria-labelledby', title.id);
    page.append(title);
    for (const { speaker, text } of STORY[id].slice(0, game.journal[id])) {
      const line = element('p', 'journal-line');
      line.append(element('span', 'journal-speaker', speaker), document.createTextNode(text));
      page.append(line);
    }
  } else {
    page.append(element('p', '', 'The first words you hear or read will appear here.'));
  }
  const nav = element('nav', 'journal-nav');
  nav.setAttribute('aria-label', 'Journal navigation');
  for (const [action, label, key] of [['earlier', 'Earlier', '←'], ['back', 'Back', 'Esc'], ['later', 'Later', '→']]) {
    const button = element('button', '');
    button.type = 'button';
    button.dataset.journal = action;
    button.disabled = (action === 'earlier' && game.selection === 0)
      || (action === 'later' && game.selection >= entries.length - 1);
    button.append(element('kbd', '', key), document.createTextNode(label));
    nav.append(button);
  }
  panel.append(header, page, nav);
}

function playerObjective(game) {
  if (game.flags.won) return 'Inspect the carving in the north wall';
  if (game.flags.arenaLocked) return '';
  if (game.scene === 'desert') return game.flags.met ? 'Enter the mountain fissure' : 'Find the old man at the foot of the mountain';
  if (!game.checkpoint && !game.collected.has('starter-sword')) return 'Pick up the shamshir at the foot of the stairs';
  if (!game.checkpoint) return 'Descend to the dry cistern';
  if (game.flags.gateOpen) return 'Cross the two-socket gate';
  const { keys } = game.player;
  if (keys.length >= 2) return 'Return to the gate north of the cistern';
  if (keys.includes('copper')) return 'Find the pale key in the eastern qanat';
  if (keys.includes('stone')) return 'Find the copper key in the western kiln';
  return 'Find the kiln and qanat keys';
}

export function createInterface(root, game) {
  root.innerHTML = `
    <div class="hud" hidden>
      <div class="meters">
        <div class="meter health"><span>HP</span><i><b></b></i><strong></strong></div>
        <div class="meter mana"><span>MP</span><i><b></b></i><strong></strong></div>
        <div class="experience"><span class="level"></span><i><b></b></i></div>
      </div>
      <div class="kit">
        <div class="slot"><kbd>D</kbd><span data-weapon></span><i data-condition></i></div>
        <div class="slot"><kbd>A</kbd><span data-spell></span></div>
        <div class="slot"><kbd>S</kbd><span data-flask></span></div>
        <div class="keys" aria-label="Collected keys"><i class="copper"></i><i class="stone"></i></div>
      </div>
      <div class="objective"></div>
      <div class="boss-meter" hidden><span lang="fa" dir="rtl">دودزاد</span><i><b></b></i></div>
    </div>
    <div class="callout notice" role="status" hidden></div>
    <div class="callout interaction" hidden><kbd>W</kbd><span></span></div>
    <button class="dialogue" hidden type="button" aria-label="Advance dialogue">
      <span class="dialogue-speaker" dir="rtl" lang="fa"></span>
      <span class="dialogue-text" dir="rtl" lang="fa"></span>
      <span class="dialogue-advance"><kbd>W</kbd><span class="dialogue-step"></span></span>
    </button>
    <section class="veil" hidden aria-label="Game menu"></section>`;
  const hud = root.querySelector('.hud');
  const end = root.querySelector('.veil');
  const note = root.querySelector('.notice');
  const interaction = root.querySelector('.interaction');
  const dialogue = root.querySelector('.dialogue');
  const health = root.querySelector('.health');
  const mana = root.querySelector('.mana');
  const xp = root.querySelector('.experience');
  const boss = root.querySelector('.boss-meter');
  const objective = root.querySelector('.objective');
  const gear = root.querySelector('[data-weapon]');
  const condition = root.querySelector('[data-condition]');
  const spell = root.querySelector('[data-spell]');
  const flask = root.querySelector('[data-flask]');
  const copper = root.querySelector('.copper');
  const stone = root.querySelector('.stone');
  const controlList = `<div class="bindings">${CONTROLS.map(([keys, label]) => command(keys, label)).join('')}</div>`;
  let menuSignature = '';
  let speechSignature = '';

  dialogue.addEventListener('click', () => { if (game.dialogue && game.mode === 'play') game.advanceDialogue(); });
  end.addEventListener('keydown', (event) => {
    if (game.mode !== 'journal') return;
    // Let the article scroll and native buttons activate with the keyboard.
    const scrolling = event.target.closest('.journal-page') && ['ArrowUp', 'ArrowDown'].includes(event.code);
    const activating = event.target.closest('button') && ['Enter', 'Space'].includes(event.code);
    if (scrolling || activating) event.stopPropagation();
  });
  end.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.journal) {
      if (button.dataset.journal === 'back') game.setMenu(game.returnMenu);
      else game.turnJournal(button.dataset.journal === 'earlier' ? -1 : 1);
      return;
    }
    if (button.dataset.retry !== undefined) { if (game.deadTimer > 1.05) game.respawn(); return; }
    if (button.dataset.index !== undefined) game.activate(Number(button.dataset.index));
  });

  function drawHUD() {
    const { player } = game;
    const setMeter = (node, current, max) => {
      node.querySelector('b').style.width = `${current / max * 100}%`;
      node.querySelector('strong').textContent = `${Math.ceil(current)} / ${max}`;
    };
    setMeter(health, player.hp, player.maxHp);
    setMeter(mana, player.mana, player.maxMana);
    xp.querySelector('.level').textContent = `LV ${player.level}`;
    xp.querySelector('b').style.width = `${player.xp / player.xpNext * 100}%`;
    const weapon = equipped(player);
    gear.textContent = WEAPONS[weapon.kind].name;
    for (const [label, name] of [[gear, weapon.kind === 'fist' ? '' : weapon.kind], [spell, player.spells[player.spellIndex] || ''], [flask, player.quick]]) {
      if (label.dataset.icon === name) continue;
      label.dataset.icon = name;
      label.parentNode.querySelector('.item-icon')?.remove();
      if (name) label.before(itemIcon(name));
    }
    condition.textContent = weapon.durability === null ? '' : `${weapon.durability}/${WEAPONS[weapon.kind].durability}`;
    condition.classList.toggle('low', weapon.durability !== null && weapon.durability <= 5);
    const selected = player.spells[player.spellIndex];
    spell.textContent = SPELLS[selected]?.name ?? '—';
    spell.dataset.kind = selected || '';
    flask.textContent = `${player.quick === 'health' ? 'Health' : 'Mana'} ×${player.flasks[player.quick]}`;
    copper.classList.toggle('found', player.keys.includes('copper'));
    stone.classList.toggle('found', player.keys.includes('stone'));
    objective.textContent = playerObjective(game);
    boss.hidden = !game.boss?.awake || game.boss?.dead || !game.flags.arenaLocked;
    if (!boss.hidden) boss.querySelector('b').style.width = `${game.boss.hp / game.boss.maxHp * 100}%`;
  }

  function drawSpeech() {
    const speech = game.mode === 'play' && game.dialogue;
    dialogue.hidden = !speech;
    if (!speech) return;
    const signature = `${speech.id}:${speech.index}`;
    if (signature === speechSignature) return;
    speechSignature = signature;
    const line = speech.lines[speech.index];
    dialogue.querySelector('.dialogue-speaker').textContent = line.speaker;
    dialogue.querySelector('.dialogue-text').textContent = line.text;
    dialogue.querySelector('.dialogue-step').textContent = `${speech.index + 1} / ${speech.lines.length}`;
  }

  function drawMenu() {
    const mode = game.mode;
    end.hidden = mode === 'play';
    if (mode === 'play') { menuSignature = ''; return; }
    const rows = game.menuItems();
    const canRetry = game.deadTimer > 1.05;
    const signature = JSON.stringify([mode, mode === 'dead' ? canRetry : game.selection, rows.map(({ label, detail, disabled }) => [label, detail, disabled])]);
    if (signature === menuSignature) return;
    menuSignature = signature;
    end.className = `veil mode-${mode}`;
    const focusedAction = document.activeElement?.dataset.journal;
    const panel = element('div', mode === 'title' ? 'title-panel' : 'menu-panel');
    end.replaceChildren(panel);
    if (mode === 'journal') {
      drawJournal(panel, game);
      const focus = [...panel.querySelectorAll('button:enabled')].find(button => button.dataset.journal === focusedAction);
      (focus || panel.querySelector('.journal-page')).focus({ preventScroll: true });
      return;
    }
    if (mode === 'title') {
      panel.innerHTML = `
        <div class="title-persian" lang="fa" dir="rtl">هامون</div>
        <h1>HAMOON</h1>
        <div class="title-mark"><i></i><span>The Salt Desert</span><i></i></div>`;
    } else if (mode === 'dead') {
      panel.append(element('h2', '', game.flags.arenaLocked ? 'Claimed by the smoke' : 'You fell'));
      panel.append(element('p', 'menu-description', 'Your memories and keys return with you.'));
      const retry = element('button', 'menu-row selected', 'Return to the cistern');
      retry.disabled = !canRetry;
      retry.dataset.retry = '';
      retry.append(element('kbd', '', 'Enter'));
      panel.append(retry);
      return;
    } else {
      panel.append(element('h2', '', TITLES[mode]));
      if (mode === 'confirm') panel.append(element('p', 'menu-description', 'A new game replaces your saved journey.'));
      if (mode === 'complete') {
        const line = element('p', 'ending-line', STORY.ending.at(-1).text);
        line.lang = 'fa';
        line.dir = 'rtl';
        panel.append(line);
      }
      if (mode === 'controls' || mode === 'pause') {
        const controls = element('div', 'control-reference');
        controls.innerHTML = mode === 'pause' ? `<div class="bindings compact">${CONTROLS.slice(0, -2).map(([keys, label]) => command(keys, label)).join('')}</div>` : controlList;
        panel.append(controls);
      }
      if (mode === 'inventory') panel.append(element('p', 'menu-description', 'Select a flask for the quick slot or equip a weapon.'));
    }

    const choices = element('div', 'menu-options');
    for (const [index, row] of rows.entries()) {
      const button = element('button', `menu-row${index === game.selection ? ' selected' : ''}`);
      button.type = 'button';
      button.dataset.index = index;
      button.disabled = Boolean(row.disabled);
      const label = element('span', 'choice-label', row.label);
      if (row.icon) button.append(itemIcon(row.icon));
      button.append(label);
      if (row.detail) button.append(element('span', 'choice-detail', row.detail));
      choices.append(button);
    }
    panel.append(choices);
    if (mode === 'title') {
      const footer = element('p', 'key-hint');
      footer.innerHTML = '<kbd>↑</kbd><kbd>↓</kbd> Select <span></span> <kbd>Enter</kbd> Confirm';
      end.append(footer, element('small', 'release-version', 'v' + version));
    } else if (mode === 'settings') {
      const footer = element('p', 'key-hint');
      footer.innerHTML = '<kbd>←</kbd><kbd>→</kbd> Adjust volume';
      panel.append(footer);
    }
  }

  return function renderUI() {
    const active = game.mode === 'play';
    hud.hidden = !active;
    if (active) drawHUD();
    drawSpeech();
    interaction.hidden = !active || !game.target || Boolean(game.dialogue) || Boolean(game.gateSequence) || game.opening !== null;
    if (!interaction.hidden) interaction.lastElementChild.textContent = game.target.hint || game.target.name;
    note.hidden = !active || !game.notice || Boolean(game.dialogue);
    if (!note.hidden) {
      note.textContent = game.notice.text;
      note.classList.toggle('above-interaction', !interaction.hidden);
    }
    drawMenu();
  };
}
