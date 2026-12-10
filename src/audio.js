const STORE = 'hamoon.audio.v1';
const DEFAULTS = { muted: false, music: .64, effects: .72 };
const BEAT = 60 / 57;
const QUIET = .0001;

const OPENING = [
  [0, 62, .68, 0], [1.32, 63.65, .71, -17], [2.78, 60, .46, 9], [3.6, 62, 1.38, -21],
];
const UNDERGROUND = [
  [0, 55, .81, -7], [1.53, 56.62, .66, -22], [3.24, 53.91, 1.38, -9],
];
const ARENA = [
  [0, 62, .36, 11], [.65, 60, .38, -19], [1.51, 56.62, .73, -13],
];

const range = (n, low, high) => Math.min(high, Math.max(low, n));
const between = (low, high) => low + Math.random() * (high - low);
const hz = (note) => 440 * 2 ** ((note - 69) / 12);

function readSettings() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORE)) || {};
    return {
      muted: typeof stored.muted === 'boolean' ? stored.muted : DEFAULTS.muted,
      music: Number.isFinite(stored.music) ? range(stored.music, 0, 1) : DEFAULTS.music,
      effects: Number.isFinite(stored.effects) ? range(stored.effects, 0, 1) : DEFAULTS.effects,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function createAudio() {
  const settings = readSettings();
  let context;
  let master;
  let musicBus;
  let effectsBus;
  let duck;
  let cave;
  let noise;
  let wind;
  let undergroundAir;
  let lastGame;
  let score;
  let position = {};
  let cisternCue = 0;
  let ambienceAt = 0;
  let duckUntil = 0;
  let resolved = false;

  function gain(dest, level = 1) {
    const node = context.createGain();
    node.gain.value = level;
    node.connect(dest);
    return node;
  }

  function smooth(parameter, value, duration = .08) {
    parameter.setTargetAtTime(value, context.currentTime, duration);
  }

  function applySettings() {
    if (!context) return;
    smooth(master.gain, settings.muted ? 0 : .8, .03);
    smooth(musicBus.gain, settings.music, .04);
    smooth(effectsBus.gain, settings.effects, .04);
  }

  function set(key, value) {
    if (key === 'muted') settings.muted = Boolean(value);
    else if (['music', 'effects'].includes(key) && Number.isFinite(value)) settings[key] = range(value, 0, 1);
    else return;
    try { localStorage.setItem(STORE, JSON.stringify(settings)); } catch { /* Storage can be disabled. */ }
    applySettings();
  }

  function filter(type, frequency, q, output) {
    const node = context.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = q;
    node.connect(output);
    return node;
  }

  function impulse(seconds) {
    const length = Math.floor(context.sampleRate * seconds);
    const buffer = context.createBuffer(2, length, context.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const samples = buffer.getChannelData(channel);
      const predelay = Math.floor((.045 + channel * .012) * context.sampleRate);
      for (let frame = predelay; frame < length; frame++) {
        const decay = (1 - frame / length) ** 3.8;
        samples[frame] = between(-1, 1) * decay;
      }
    }
    return buffer;
  }

  function air(frequency, q) {
    const volume = gain(effectsBus, 0);
    const color = filter('bandpass', frequency, q, volume);
    const source = context.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    source.connect(color);
    source.start(0, between(0, noise.duration));
    return { volume, color };
  }

  function unlock() {
    if (!context) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      context = new AudioContext();
      const compressor = context.createDynamicsCompressor();
      compressor.threshold.value = -13;
      compressor.knee.value = 16;
      compressor.ratio.value = 3;
      compressor.attack.value = .008;
      compressor.release.value = .19;
      compressor.connect(context.destination);
      master = gain(compressor, settings.muted ? 0 : .8);
      musicBus = gain(master, settings.music);
      effectsBus = gain(master, settings.effects);
      duck = gain(musicBus);
      cave = context.createConvolver();
      cave.buffer = impulse(2.35);
      cave.connect(gain(effectsBus, .29));
      noise = context.createBuffer(1, context.sampleRate * 3, context.sampleRate);
      const samples = noise.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = between(-1, 1);
      wind = air(410, .4);
      undergroundAir = air(120, 1.25);
    }
    if (context.state === 'suspended') context.resume().catch(() => {});
  }

  function route(output, pan = 0, level = 1) {
    const volume = gain(output, level);
    if (context.createStereoPanner) {
      const stereo = context.createStereoPanner();
      stereo.pan.value = range(pan, -1, 1);
      stereo.connect(volume);
      return { input: stereo, dispose: () => { stereo.disconnect(); volume.disconnect(); } };
    }
    return { input: volume, dispose: () => volume.disconnect() };
  }

  function echo(output, level, target) {
    if (!level) return null;
    const send = gain(target, level);
    output.connect(send);
    return send;
  }

  function tone(output, time, duration, from, to, amplitude, type = 'sine', attack = .014) {
    const osc = context.createOscillator();
    const env = gain(output, QUIET);
    osc.type = type;
    osc.frequency.setValueAtTime(from, time);
    osc.frequency.exponentialRampToValueAtTime(to, time + duration * .86);
    env.gain.setValueAtTime(QUIET, time);
    env.gain.exponentialRampToValueAtTime(amplitude, time + Math.min(attack, duration * .4));
    env.gain.exponentialRampToValueAtTime(QUIET, time + duration);
    osc.connect(env);
    osc.start(time);
    osc.stop(time + duration + .01);
    osc.onended = () => { osc.disconnect(); env.disconnect(); };
  }

  function hiss(output, time, duration, from, to, amplitude, q = .9, attack = .016) {
    const source = context.createBufferSource();
    const env = gain(output, QUIET);
    const band = filter('bandpass', from, q, env);
    band.frequency.setValueAtTime(from, time);
    band.frequency.exponentialRampToValueAtTime(to, time + duration * .9);
    env.gain.setValueAtTime(QUIET, time);
    env.gain.exponentialRampToValueAtTime(amplitude, time + Math.min(attack, duration * .45));
    env.gain.exponentialRampToValueAtTime(QUIET, time + duration);
    source.buffer = noise;
    source.connect(band);
    source.start(time, between(0, .8));
    source.stop(time + duration + .01);
    source.onended = () => { source.disconnect(); band.disconnect(); env.disconnect(); };
  }

  function ney(output, at, note, duration, level, inflection) {
    const airLead = between(.048, .11);
    const pitch = hz(note);
    const attack = between(.05, .095);
    const start = at + airLead;
    const release = start + duration;
    hiss(output, at, airLead + .16, 1730, 950, level * .36, .65, .036);
    hiss(output, start, duration, pitch * 4.12, pitch * 3.43, level * .12, 1.3, .075);
    hiss(output, release - .07, .19, 1100, 650, level * .1, .6, .05);

    const reed = context.createOscillator();
    const body = gain(output, QUIET);
    const toneColor = filter('lowpass', 2400, .5, body);
    reed.setPeriodicWave(context.createPeriodicWave(
      new Float32Array(7),
      new Float32Array([0, 1, .24, .148, .051, .022, .013]),
    ));
    reed.frequency.value = pitch;
    reed.detune.setValueAtTime(-36 + inflection, start);
    reed.detune.linearRampToValueAtTime(inflection, start + .082);
    reed.detune.linearRampToValueAtTime(inflection + 6, start + duration * .46);
    reed.detune.linearRampToValueAtTime(inflection - 16, release);
    body.gain.setValueAtTime(QUIET, start);
    body.gain.exponentialRampToValueAtTime(level, start + attack);
    body.gain.linearRampToValueAtTime(level * .7, start + duration * .68);
    body.gain.exponentialRampToValueAtTime(QUIET, release + .07);

    const vibrato = context.createOscillator();
    const depth = gain(reed.detune, 0);
    vibrato.frequency.value = between(3.55, 4.94);
    depth.gain.setValueAtTime(0, start);
    depth.gain.linearRampToValueAtTime(between(5, 12), start + duration * .42);
    depth.gain.linearRampToValueAtTime(3, release);
    vibrato.connect(depth);
    reed.connect(toneColor);
    vibrato.start(start);
    reed.start(start);
    reed.stop(release + .08);
    vibrato.stop(release + .08);
    reed.onended = () => { reed.disconnect(); vibrato.disconnect(); depth.disconnect(); toneColor.disconnect(); body.disconnect(); };
  }

  function phrase(output, at, notes, level) {
    for (const [offset, note, duration, inflection] of notes) {
      ney(output, at + offset * BEAT + between(.005, .045), note, duration, level, inflection);
    }
  }

  function drum(output, at, level, rim = false) {
    const tension = between(.94, 1.06);
    const fundamental = rim ? 142 : 59;
    tone(output, at, rim ? .17 : .52, fundamental * 1.49 * tension, fundamental * tension, level, 'sine', .009);
    tone(output, at, .23, fundamental * 2.45 * tension, fundamental * 2.02 * tension, level * .24, 'sine', .009);
    hiss(output, at, .16, rim ? 2020 : 680, 280, level * .79, .64, .007);
  }

  function spatial(data, maximum = 420, wet = lastGame?.scene === 'dungeon' ? .26 : .04) {
    const player = lastGame?.player;
    const dx = player && Number.isFinite(data.x) ? data.x - player.x : 0;
    const dy = player && Number.isFinite(data.y) ? data.y - player.y : 0;
    const falloff = range(1 - Math.hypot(dx, dy) / maximum, 0, 1);
    const voice = route(effectsBus, range(dx / 175, -.84, .84), falloff);
    const send = echo(voice.input, wet * falloff, cave);
    return {
      ...voice,
      finish() {
        setTimeout(() => { voice.dispose(); send?.disconnect(); }, 2900);
      },
    };
  }

  function step(output, at, surface, dodge = false) {
    const change = between(.81, 1.19);
    const volume = between(.13, .22) * (dodge ? 1.33 : 1);
    if (surface === 'stone') {
      tone(output, at, .16, 173 * change, 113 * change, volume * .33, 'triangle');
      hiss(output, at, .14, 1080 * change, 410, volume * 1.2, 1.2, .009);
    } else if (surface === 'salt') {
      hiss(output, at, .16, 2900 * change, 1260, volume * 1.9, 1.3, .008);
      hiss(output, at + .028, .075, 870 * change, 410, volume * .62);
    } else {
      hiss(output, at, .2, 1470 * change, 470, volume * 1.52, .9, .036);
    }
  }

  function creature(output, at, kind, attacking, alert) {
    const intensity = attacking ? 1.18 : alert ? .62 : 1;
    const tick = (offset, start, end, vol, duration = .10) => hiss(output, at + offset, duration, start, end, vol * intensity, 1.5, .009);
    const rattle = (offset, start, end, vol) => tone(output, at + offset, .11, start, end, vol * intensity, 'triangle', .008);
    switch (kind) {
      case 'skeleton':
        rattle(0, 610, 245, .12);
        rattle(.052, 450, 180, .09);
        tick(.075, 3000, 640, .39, .16);
        break;
      case 'snake':
        tick(0, 4680, attacking ? 1260 : 2820, .36, attacking ? .18 : .31);
        tick(.092, 2600, 4700, .13, .12);
        break;
      case 'bat':
        rattle(0, 1770, 860, .08);
        rattle(.073, 2100, 980, .10);
        tick(.085, 1650, 700, .34, .18);
        break;
      case 'spider':
        tick(0, 1820, 820, .24, .08);
        tick(.09, 2200, 830, .29, .08);
        tick(.17, 2460, 610, .33, .10);
        break;
      case 'scorpion':
        tick(0, 800, 1820, .28, .23);
        rattle(.12, 245, 155, .11);
        tick(.19, 3400, 780, .33, .10);
        break;
      case 'rat':
        tick(0, 1920, 885, .26);
        tick(.072, 2640, 1110, .36, .125);
        if (attacking) rattle(.055, 1360, 760, .07);
        break;
    }
  }

  function duckMusic(at, duration) {
    duckUntil = Math.max(duckUntil, at + duration);
    duck.gain.cancelScheduledValues(at);
    duck.gain.setTargetAtTime(.26, at, .045);
    duck.gain.setTargetAtTime(1, duckUntil, .18);
  }

  function emit(name, data = {}) {
    if (!context || context.state !== 'running') return;
    const time = context.currentTime + .007;
    const close = name.startsWith('boss-') || name.startsWith('gate-');
    const voice = spatial(data, close ? 760 : 420, name === 'threshold' ? .85 : undefined);
    const output = voice.input;
    voice.finish();
    const note = (offset, duration, from, to, level, type, attack) => tone(output, time + offset, duration, from, to, level, type, attack);
    const breath = (offset, duration, from, to, level, q, attack) => hiss(output, time + offset, duration, from, to, level, q, attack);
    const tint = between(.87, 1.13);
    const creatureEvent = /^creature-(\w+)-(windup|attack)$/.exec(name);
    if (creatureEvent) {
      creature(output, time, creatureEvent[1], creatureEvent[2] === 'attack', data.alert);
      return;
    }
    switch (name) {
      case 'step':
        step(output, time, data.surface);
        break;
      case 'dodge':
        step(output, time, data.surface, true);
        breath(0, .31, 1660, 530, .42, .61, .041);
        break;
      case 'sword-swing':
      case 'fist-swing':
        breath(0, .2, 2700 * tint, 640, name === 'sword-swing' ? .62 : .34, 1.1, .035);
        break;
      case 'sword-hit':
        note(0, .2, 880 * tint, 580 * tint, .12, 'triangle', .008);
        breath(0, .16, 3040, 750, .67, 1.2, .006);
        break;
      case 'fist-hit':
      case 'hurt':
        note(0, .25, 173 * tint, 53, name === 'hurt' ? .45 : .32, 'sine', .009);
        breath(0, .19, 827 * tint, 290, .5, .91, .01);
        break;
      case 'axe-swing':
        breath(0, .35, 1550 * tint, 270, .85, .56, .074);
        note(.078, .22, 151, 68, .15, 'sine', .045);
        break;
      case 'axe-hit':
        note(0, .35, 177 * tint, 47, .58, 'triangle', .006);
        breath(0, .22, 1360, 340, .91, .84, .009);
        break;
      case 'weapon-low':
        note(.075, .19, 1090, 634, .08, 'triangle');
        break;
      case 'weapon-break':
        breath(0, .16, 3500, 390, 1.1, .76, .007);
        breath(.07, .15, 1950, 810, .62);
        note(.04, .39, 370, 212, .24, 'triangle', .009);
        break;
      case 'fire-cast':
        breath(0, .21, 440, 2350, .68, .79, .043);
        breath(.11, .33, 2270, 470, .93, .66, .037);
        note(.11, .41, 126, 53, .36, 'triangle', .024);
        break;
      case 'fire-hit':
        drum(output, time, .45);
        breath(.015, .35, 1800, 400, .75, .81, .02);
        break;
      case 'ice-cast':
      case 'ice-hit':
        breath(0, .17, 4170, 1470, .61, 1.15, .009);
        note(0, .51, 1437 * tint, 1422 * tint, .16, 'sine', .011);
        note(.03, .61, 2281 * tint, 2240 * tint, .093, 'sine', .01);
        note(.087, .65, 842 * tint, 823 * tint, .15, 'triangle', .016);
        break;
      case 'flask-health':
      case 'flask-mana':
        note(0, .20, 821 * tint, 680, .12, 'triangle');
        breath(.105, .29, 458, 260, .32, 2.8, .063);
        note(.17, .15, 350, 139, .19, 'sine', .02);
        note(.31, .19, 237, 358, .11, 'sine', .036);
        break;
      case 'flask-empty':
      case 'spell-empty':
        note(0, .13, 410, 272, .08, 'triangle', .01);
        breath(.046, .11, 741, 379, .18, 1.7);
        break;
      case 'flask-full':
      case 'pickup':
        note(0, .29, 553, 559, .097, 'triangle');
        note(.068, .33, 827, 815, .065, 'sine');
        break;
      case 'key-copper':
        note(0, .51, 1088, 1040, .22, 'triangle', .009);
        note(.047, .73, 1760, 1731, .14, 'sine', .009);
        note(.105, .55, 2155, 2122, .08, 'sine', .013);
        break;
      case 'key-stone':
        breath(0, .19, 865, 170, .53, 1.16, .01);
        note(.019, .56, 410, 392, .25, 'triangle', .01);
        note(.13, .48, 627, 597, .095, 'sine', .016);
        break;
      case 'turn-copper':
        note(0, .4, 540, 245, .21, 'triangle', .015);
        note(.067, .28, 1100, 520, .15, 'triangle', .012);
        breath(0, .4, 1330, 350, .66, 1.1, .039);
        break;
      case 'turn-stone':
        breath(0, .55, 630, 133, .84, .91, .055);
        note(.18, .63, 130, 45, .41, 'triangle', .019);
        breath(.40, .1, 1020, 290, .45, .6, .009);
        break;
      case 'threshold':
        breath(0, .84, 480, 99, .33, .77, .12);
        ney(output, time + .19, 60, .82, .05, -20);
        break;
      case 'gate-open':
      case 'shortcut':
        breath(0, .77, 430, 170, .64, 1.3, .056);
        note(.10, .83, 91, 37, .28, 'sine', .08);
        break;
      case 'gate-close':
        breath(0, .72, 1800, 419, .79, .73, .065);
        breath(.26, .85, 440, 109, .83, .8, .035);
        drum(output, time + .38, .82);
        note(.39, 1.42, 75, 35, .68, 'sine', .026);
        break;
      case 'boss-breath':
      case 'boss-windup': {
        const slam = data.attackKind === 'slam';
        const rush = data.attackKind === 'rush';
        const rise = name === 'boss-breath' ? 1.15 : slam ? .70 : rush ? .53 : .45;
        duckMusic(time, rise + .30);
        breath(0, rise, slam ? 490 : 780, rush ? 1650 : 208, .82, 2.7, rise * .28);
        note(.047, rise, rush ? 170 : 76, slam ? 42 : 105, .26, 'triangle', rise * .26);
        break;
      }
      case 'boss-attack':
        breath(0, .64, data.attackKind === 'rush' ? 2400 : 1050, 150, 1.05, .7, .049);
        drum(output, time + .04, data.attackKind === 'slam' ? .88 : .43);
        break;
      case 'learn-fire':
      case 'learn-ice':
      case 'checkpoint':
      case 'level-up': {
        const ice = name === 'learn-ice';
        note(0, .65, ice ? 521 : 294, ice ? 535 : 291, .15, 'triangle', .035);
        note(.18, .72, ice ? 699 : 440, ice ? 705 : 433, .18, 'sine', .05);
        note(.34, .91, ice ? 880 : 523, ice ? 876 : 519, .11, 'sine', .07);
        break;
      }
      case 'enemy-death':
        breath(0, .28, 995 * tint, 215, .53, .63, .028);
        note(.02, .29, 216 * tint, 79, .2, 'triangle', .019);
        break;
      case 'boss-death':
      case 'player-death':
        breath(0, 1.62, 652, 128, 1.0, .83, .15);
        note(0, 1.41, 89, 41, .47, 'triangle', .105);
        break;
      case 'dialogue':
      case 'menu':
      case 'spell-select':
      case 'weapon-select':
        note(0, .11, name === 'dialogue' ? 440 : 443, 290, .067, 'triangle', .007);
        break;
    }
  }

  function transition(track, time) {
    if (score) {
      score.output.gain.setTargetAtTime(0, time, track === 'gate' ? .075 : .46);
      const old = score;
      setTimeout(() => { old.output.disconnect(); old.reverb.disconnect(); }, 8200);
    }
    const output = gain(duck, 0);
    const wet = gain(output, track === 'desert' ? .15 : .47);
    const reverb = context.createConvolver();
    reverb.buffer = cave.buffer;
    reverb.connect(wet);
    const source = gain(output);
    source.connect(reverb);
    output.gain.setTargetAtTime(1, time, .38);
    score = { track, output, reverb, source, tick: 0, next: time + .14, lastPhrase: -Infinity };
    if (track === 'gate') hiss(source, time + .18, .78, 1010, 380, .29, 1.4, .14);
    if (track !== 'victory') resolved = false;
  }

  function scheduleBeat(current, time, game) {
    const { track, tick, source } = current;
    if (track === 'desert') {
      const distance = position.oldMan;
      if (distance < 360 && time - current.lastPhrase > 23 * BEAT) {
        current.lastPhrase = time;
        phrase(source, time, OPENING, .082);
      }
      if (game.flags.met && [5, 13].includes(tick % 16)) drum(source, time, .106);
    } else if (track === 'dungeon') {
      if (tick % 24 === 3) phrase(source, time, UNDERGROUND, .063);
      if ([0, 9].includes(tick % 16)) drum(source, time, .12);
      if (tick % 24 === 2) tone(source, time, 2.6, hz(37), hz(36.8), .038, 'sine', .41);
    } else if (track === 'boss' && tick > 0) {
      if (tick % 8 === 2) phrase(source, time, ARENA, .092);
      if ([1, 4, 6].includes(tick % 8)) drum(source, time, .24);
      if (tick % 8 === 7) drum(source, time, .115, true);
    } else if (track === 'victory' && tick % 24 === 1 && !resolved) {
      current.lastPhrase = time;
      phrase(source, time, OPENING.slice(0, 3), .087);
    }
  }

  function ambience(game, time) {
    if (time < ambienceAt) return;
    ambienceAt = time + .18;
    const world = game.world;
    const player = game.player;
    const measure = (object) => object ? Math.hypot(player.x - object.x, player.y - object.y) : Infinity;
    position = {
      oldMan: measure(world.objects.find((object) => object.id === 'old-man')),
      entrance: measure(world.objects.find((object) => object.type === 'entrance')),
      cistern: measure(world.checkpoint),
    };
    const outside = game.scene === 'desert';
    const sheltered = range(position.entrance / 245, .12, 1);
    const strength = .26 + .06 * Math.sin(time * .57) + .032 * Math.sin(time * 1.83);
    smooth(wind.volume.gain, outside ? strength * sheltered : 0, .42);
    smooth(wind.color.frequency, 430 + Math.sin(time * .76) * 157, .29);
    const caveLevel = outside ? .14 * (1 - sheltered) : .155;
    smooth(undergroundAir.volume.gain, caveLevel, .43);
    smooth(undergroundAir.color.frequency, 122 + Math.sin(time * .58) * 25, .31);

    if (position.cistern < 185 && !game.flags.arenaLocked && time >= cisternCue) {
      cisternCue = time + between(2.7, 4.7);
      const left = spatial({ x: world.checkpoint.x - 113, y: world.checkpoint.y - 46 }, 300, .5);
      const right = spatial({ x: world.checkpoint.x + 113, y: world.checkpoint.y - 46 }, 300, .6);
      hiss(left.input, time, .37, 1040, 277, .32, .82, .042);
      hiss(left.input, time + .09, .3, 700, 387, .24, .61, .051);
      const at = time + between(.48, .74);
      tone(right.input, at, .55, 1431, 891, .084, 'sine', .011);
      tone(right.input, at + .032, .44, 937, 749, .069, 'sine', .013);
      left.finish();
      right.finish();
    }
  }

  function update(game) {
    lastGame = game;
    if (!context || context.state !== 'running') return;
    const now = context.currentTime;
    const track = game.mode === 'title' ? 'desert' : game.music;
    ambience(game, now);
    if (score?.track !== track) transition(track, now);
    if (track === 'victory' && (game.dialogue?.id === 'ending' || game.ending) && !resolved) {
      resolved = true;
      if (now - score.lastPhrase < 6.5) {
        ney(score.source, Math.max(now + .12, score.lastPhrase + 3.67 * BEAT), 57, 1.81, .087, -6);
      } else {
        phrase(score.source, now + .18, [...OPENING.slice(0, 3), [3.67, 57, 1.81, -6]], .087);
      }
    }
    if (score.next < now - .8) score.next = now + .02;
    while (score.next <= now + .12) {
      scheduleBeat(score, score.next, game);
      score.tick++;
      score.next += BEAT;
    }
  }

  return { unlock, emit, update, set, settings };
}
