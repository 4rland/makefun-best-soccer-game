// The screenshot scenes behind ?shot=start|play|action|end. Each one plays the real rules
// forward from a fresh match for a fixed number of ticks, with both sides driven by the same
// AI a bystander sees, so a frame is what this match really looks like and the same seed
// always gives the same frame.
//
//   start  — the title card over a settled pitch
//   play   — sixteen seconds into an even first half
//   action — a break, ball deep in one side's attacking third
//   end    — the full-time whistle after a complete match
import { MODE_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const STEP = 1 / 60;

export function stageShot(name, match) {
  const state = match.state;
  if (name === 'start') return { screen: SCREEN_TITLE };

  const seconds = name === 'end' ? 95 : name === 'action' ? 34 : 16;
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    match.step(STEP, {});
    if (name === 'action' && state.mode === 'goal') break;
    if (state.mode === MODE_OVER) break;
  }
  return { screen: state.mode === MODE_OVER ? SCREEN_OVER : SCREEN_PLAY };
}