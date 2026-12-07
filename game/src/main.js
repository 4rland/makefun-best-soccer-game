// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between three screens: title, play, and full time.
//
// ?seed=N fixes the match's randomness. ?shot=start|play|action|end (with &seed=N) stages
// that scene instead of running the loop, paints it and sets window.__shotReady.
import { FULL, RESULT_KEY, SOUND_KEY, STEP } from './config.js';
import { createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';
import { createMatch, EVENT_GOAL, EVENT_KICK, EVENT_WHISTLE } from './world.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const match = createMatch(seed);
const renderer = createRenderer(canvas, mulberry(seed));

function mulberry(value) {
  let state = value >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const input = createInput(window);
let screen = SCREEN_TITLE;
let goalFlash = 0;
let clock = 0;
let paused = false;

function lastResult() {
  try {
    return window.localStorage.getItem(RESULT_KEY) || '';
  } catch {
    return '';
  }
}

function saveResult(text) {
  try {
    window.localStorage.setItem(RESULT_KEY, text);
  } catch {
    // Storage can be off (private windows): the record then lasts this visit only.
  }
}

function soundOn() {
  try {
    return window.localStorage.getItem(SOUND_KEY) !== 'off';
  } catch {
    return true;
  }
}

function announce(text) {
  if (status.textContent !== text) status.textContent = text;
}

function beginMatch() {
  screen = SCREEN_PLAY;
  match.kickoff(1);
  goalFlash = 0;
  clock = 0;
}

if (shot) {
  // Staged scene: paint the frame, then signal the screenshot tool that it is ready.
  const staged = stageShot(shot, match);
  screen = staged.screen;
  goalFlash = shot === 'action' ? 0.6 : 0;
  renderer.draw(match.state, { screen, clock, goalFlash });
  renderer.draw(match.state, { screen, clock, goalFlash });
  window.__shotReady = true;
} else {
  let last = performance.now();
  let accumulator = 0;

  function frame(now) {
    const elapsed = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    if (!paused) accumulator += elapsed;
    while (accumulator >= STEP) {
      accumulator -= STEP;
      step(STEP);
    }
    clock += elapsed;
    if (goalFlash > 0) goalFlash = Math.max(0, goalFlash - elapsed * 0.9);
    renderer.draw(match.state, { screen, clock, goalFlash });
    requestAnimationFrame(frame);
  }

  function step(dt) {
    if (screen === SCREEN_TITLE) {
      if (input.consume('Space')) beginMatch();
      return;
    }
    if (screen === SCREEN_OVER) {
      if (input.consume('Space')) {
        match.state.score = [0, 0];
        match.state.clock = 0;
        match.state.half = 1;
        beginMatch();
      }
      return;
    }
    if (input.consume('KeyP')) paused = !paused;
    if (input.consume('KeyM')) {
      try {
        window.localStorage.setItem(SOUND_KEY, soundOn() ? 'off' : 'on');
      } catch {
        // Ignore: sound preference is optional.
      }
    }
    const event = match.step(dt, input.read());
    if (event & EVENT_GOAL) {
      goalFlash = 1;
      announce(`${match.state.score[0]} ${match.state.score[1]}, goal`);
    }
    if (event & EVENT_WHISTLE) {
      announce(`Half time, ${match.state.score[0]} ${match.state.score[1]}`);
    }
    if (match.state.mode === 'over') {
      screen = SCREEN_OVER;
      const [a, b] = match.state.score;
      const text = a === b ? `drew ${a} ${b}` : a > b ? `won ${a} ${b}` : `lost ${a} ${b}`;
      saveResult(text);
      announce(`Full time: ${text}`);
    }
    if (match.state.mode === 'halftime' && match.state.modeTimer > 0) {
      paused = false;
    }
  }

  renderer.draw(match.state, { screen, clock, goalFlash });
  requestAnimationFrame(frame);
}

// Keyboard and window focus on the canvas, so the first key press starts the match.
canvas.focus();
canvas.addEventListener('pointerdown', () => {
  if (screen === SCREEN_TITLE) beginMatch();
  else if (screen === SCREEN_OVER) {
    match.state.score = [0, 0];
    match.state.clock = 0;
    match.state.half = 1;
    beginMatch();
  }
});
