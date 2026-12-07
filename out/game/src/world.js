// The match itself: teams, ball, rules, clock and both the human's controls and the AI.
// Pure simulation — no canvas, no DOM. `createMatch(seed)` returns an object whose
// `step(dt, input)` advances one tick; everything the renderer needs is on `match.state`.
import {
  BALL,
  FIELD,
  FULL,
  GOAL,
  HALF,
  PLAYER,
  STEP,
  TEAM_SIZE,
  TEAMS,
} from './config.js';
import { angleTo, approachAngle, clamp, dist } from './mathx.js';
import { between, createRandom } from './random.js';

export const MODE_KICKOFF = 'kickoff';
export const MODE_PLAY = 'play';
export const MODE_GOAL = 'goal';
export const MODE_HALFTIME = 'halftime';
export const MODE_OVER = 'over';

export const EVENT_GOAL = 1;
export const EVENT_WHISTLE = 2;
export const EVENT_KICK = 4;
export const EVENT_POST = 8;

const PITCH_MID = (FIELD.left + FIELD.right) / 2;
const PITCH_CY = (FIELD.top + FIELD.bottom) / 2;

/** Formation slots, in units of "fraction of the pitch from own goal line to halfway".
 *  Index 0 is the goalkeeper, the rest are outfield. */
const FORMATION = [
  { depth: 0.045, spread: 0.0 },
  { depth: 0.26, spread: -0.34 },
  { depth: 0.26, spread: 0.34 },
  { depth: 0.52, spread: -0.2 },
  { depth: 0.52, spread: 0.2 },
];

function makePlayer(team, index, side) {
  const slot = FORMATION[index];
  return {
    team,
    index,
    side, // -1 attacks the left goal, +1 attacks the right goal
    isKeeper: index === 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    facing: side > 0 ? 0 : Math.PI,
    stamina: PLAYER.stamina,
    homeX: 0,
    homeY: 0,
    kickLock: 0,
  };
}

/** Where this player's formation slot sits when the ball is at (ballX, ballY). */
function homeFor(player, ball) {
  const slot = FORMATION[player.index];
  const goalX = player.side > 0 ? FIELD.left : FIELD.right; // own goal
  const ownHalfSpan = Math.abs(PITCH_MID - goalX);
  let x = goalX + (PITCH_MID - goalX) * slot.depth;
  let y = PITCH_CY + slot.spread * (FIELD.bottom - FIELD.top) * 0.5;
  if (player.isKeeper) {
    // Keeper tracks the ball's y but never strays far from the line.
    y = clamp(ball.y, PITCH_CY - GOAL.halfMouth, PITCH_CY + GOAL.halfMouth);
    x = goalX + ownHalfSpan * 0.028;
  } else {
    // The whole side slides toward the ball, more so the closer the slot is to it, and pushes
    // up field into the attacking half when the ball is already there.
    const drift = clamp((ball.x - PITCH_MID) / ownHalfSpan, -1, 1);
    x += drift * ownHalfSpan * 0.34 * (0.4 + slot.depth);
    const push = clamp((Math.abs(ball.x - PITCH_MID) / ownHalfSpan - 0.15) * (ball.x - PITCH_MID > 0 === player.side > 0 ? 1.4 : 0.5), 0, 0.9);
    x += player.side * ownHalfSpan * push * (0.35 + slot.depth);
    y += clamp(ball.y - PITCH_CY, -260, 260) * 0.28;
  }
  return { x: clamp(x, FIELD.left + 12, FIELD.right - 12), y: clamp(y, FIELD.top + 14, FIELD.bottom - 14) };
}

export function createMatch(seed) {
  const next = createRandom(seed);
  const players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let index = 0; index < TEAM_SIZE; index += 1) {
      players.push(makePlayer(team, index, TEAMS[team].side));
    }
  }

  const state = {
    clock: 0,
    half: 1,
    mode: MODE_KICKOFF,
    modeTimer: 1.4,
    score: [0, 0],
    ball: { x: PITCH_MID, y: PITCH_CY, z: 0, vx: 0, vy: 0, vz: 0, spin: 0, holder: -1, lastTouch: -1 },
    players,
    controlled: -1,
    message: '',
    messageTimer: 0,
    /** True while nobody is steering: the AI drives the human's player too (title screen, screenshots). */
    idle: true,
    charge: 0,
    seed,
  };

  let chargeHeld = 0;

  function kickoff(towards) {
    const ball = state.ball;
    ball.x = PITCH_MID;
    ball.y = PITCH_CY;
    ball.z = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.holder = -1;
    ball.lastTouch = -1;
    for (const p of players) {
      const home = homeFor(p, ball);
      p.x = home.x;
      p.y = home.y;
      p.vx = 0;
      p.vy = 0;
      p.kickLock = 0;
      p.facing = p.side > 0 ? 0 : Math.PI;
    }
    // The side that conceded restarts: nudge one of their midfielders onto the ball.
    const takers = players.filter((p) => p.team === (towards === 1 ? 0 : 1) && !p.isKeeper);
    if (takers.length) {
      const taker = takers[takers.length - 1];
      taker.x = PITCH_MID - taker.side * 22;
      taker.y = PITCH_CY;
    }
    state.mode = MODE_KICKOFF;
    state.modeTimer = 1.2;
  }

  kickoff(1);

  function nearestOfTeam(team, x, y, skipKeeper) {
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      if (p.team !== team) continue;
      if (skipKeeper && p.isKeeper) continue;
      const d = dist(p.x, p.y, x, y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return { player: best, distance: bestD };
  }

  function note(text, seconds) {
    state.message = text;
    state.messageTimer = seconds;
  }

  function endMatch() {
    state.mode = MODE_OVER;
    state.modeTimer = 0;
    const [a, b] = state.score;
    note(a === b ? 'FULL TIME — HONOURS EVEN' : `FULL TIME — ${a > b ? TEAMS[0].short : TEAMS[1].short} WIN`, 6);
    return EVENT_WHISTLE;
  }

  function tryGoal() {
    const ball = state.ball;
    if (ball.z > GOAL.bar) return 0;
    const inMouth = Math.abs(ball.y - PITCH_CY) < GOAL.halfMouth - BALL.radius * 0.4;
    if (!inMouth) return 0;
    if (ball.x < FIELD.left - BALL.radius * 0.5) {
      // Left goal: the away side (index 1) scores.
      state.score[1] += 1;
      note(`${TEAMS[1].short} SCORE`, 2.2);
      state.mode = MODE_GOAL;
      state.modeTimer = 2.1;
      return EVENT_GOAL;
    }
    if (ball.x > FIELD.right + BALL.radius * 0.5) {
      state.score[0] += 1;
      note(`${TEAMS[0].short} SCORE`, 2.2);
      state.mode = MODE_GOAL;
      state.modeTimer = 2.1;
      return EVENT_GOAL;
    }
    return 0;
  }

  function kick(player, power, loft, aimX, aimY) {
    const ball = state.ball;
    const angle = Math.atan2(aimY - ball.y, aimX - ball.x);
    ball.holder = -1;
    ball.lastTouch = player.index + player.team * TEAM_SIZE;
    ball.vx = Math.cos(angle) * power;
    ball.vy = Math.sin(angle) * power;
    ball.vz = power * loft;
    ball.z = Math.max(ball.z, 1);
    player.kickLock = PLAYER.kickLock;
    return EVENT_KICK;
  }

  /** Steer one player toward (tx,ty) with a sprint multiplier, applying stamina. */
  function drivePlayer(p, tx, ty, dt, sprint) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    let speed = PLAYER.walk;
    const wantsSprint = sprint && p.stamina > 3;
    if (wantsSprint) {
      speed = PLAYER.sprint;
      p.stamina = Math.max(0, p.stamina - PLAYER.drain * dt);
    } else {
      p.stamina = Math.min(PLAYER.stamina, p.stamina + PLAYER.regen * dt);
    }
    if (d > 1.5) {
      const step = Math.min(speed * dt, d);
      p.vx = (dx / d) * (step / dt);
      p.vy = (dy / d) * (step / dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.facing = approachAngle(p.facing, Math.atan2(dy, dx), PLAYER.turn * dt);
    } else {
      p.vx = 0;
      p.vy = 0;
    }
    p.x = clamp(p.x, FIELD.left + 4, FIELD.right - 4);
    p.y = clamp(p.y, FIELD.top + 6, FIELD.bottom - 6);
    if (p.kickLock > 0) p.kickLock -= dt;
  }

  /** Ball carried by `p`: sit a touch ahead of the player, moving with them. */
  function carry(p, dt) {
    const ball = state.ball;
    const ahead = PLAYER.touch * 1.35;
    const tx = p.x + Math.cos(p.facing) * ahead;
    const ty = p.y + Math.sin(p.facing) * ahead;
    ball.x += (tx - ball.x) * Math.min(1, dt * 16);
    ball.y += (ty - ball.y) * Math.min(1, dt * 16);
    ball.z = 0;
    ball.vx = p.vx * 0.9;
    ball.vy = p.vy * 0.9;
    ball.vz = 0;
    ball.holder = p.index + p.team * TEAM_SIZE;
  }

  function borrowBall(dt) {
    // Free ball: gravity, bounce, ground friction, goal-line and touchline handling.
    const ball = state.ball;
    if (ball.holder >= 0) return 0;
    ball.z += ball.vz * dt;
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (ball.vz < -60) {
        ball.vz = -ball.vz * BALL.bounce;
      } else {
        ball.vz = 0;
      }
    }
    if (ball.z === 0) {
      const decay = Math.pow(BALL.friction, dt);
      ball.vx *= decay;
      ball.vy *= decay;
      const speed = Math.hypot(ball.vx, ball.vy);
      if (speed < BALL.minRoll) {
        ball.vx = 0;
        ball.vy = 0;
      }
    }
    ball.x += ball.vx * dt;
    ball.y += ball.vy * dt;
    ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.02;

    // Posts and crossbar: a clang, a rebound, no goal.
    const mouthTop = PITCH_CY - GOAL.halfMouth;
    const mouthBottom = PITCH_CY + GOAL.halfMouth;
    let event = 0;
    if (ball.x < FIELD.left + GOAL.depth && ball.x > FIELD.left - 4) {
      if (Math.abs(ball.y - mouthTop) < BALL.radius + GOAL.post || Math.abs(ball.y - mouthBottom) < BALL.radius + GOAL.post) {
        ball.vx = Math.abs(ball.vx) * 0.68;
        ball.y += ball.y < PITCH_CY ? -2 : 2;
        event = EVENT_POST;
      }
    }
    if (ball.x > FIELD.right - GOAL.depth && ball.x < FIELD.right + 4) {
      if (Math.abs(ball.y - mouthTop) < BALL.radius + GOAL.post || Math.abs(ball.y - mouthBottom) < BALL.radius + GOAL.post) {
        ball.vx = -Math.abs(ball.vx) * 0.68;
        ball.y += ball.y < PITCH_CY ? -2 : 2;
        event = EVENT_POST;
      }
    }

    event |= tryGoal();
    if (event & EVENT_GOAL) return event;

    // Touchlines: keep the ball on the pitch, bounce off the hoardings softly. The goal mouth
    // is the exception — there the ball may pass the goal line (tryGoal above decides it).
    const inMouth = Math.abs(ball.y - PITCH_CY) < GOAL.halfMouth;
    if (ball.y < FIELD.top + BALL.radius) {
      ball.y = FIELD.top + BALL.radius;
      ball.vy = Math.abs(ball.vy) * 0.45;
    }
    if (ball.y > FIELD.bottom - BALL.radius) {
      ball.y = FIELD.bottom - BALL.radius;
      ball.vy = -Math.abs(ball.vy) * 0.45;
    }
    if (!inMouth) {
      if (ball.x < FIELD.left + BALL.radius) {
        ball.x = FIELD.left + BALL.radius;
        ball.vx = Math.abs(ball.vx) * 0.45;
      }
      if (ball.x > FIELD.right - BALL.radius) {
        ball.x = FIELD.right - BALL.radius;
        ball.vx = -Math.abs(ball.vx) * 0.45;
      }
    } else {
      // Inside the mouth: roll into the net and stop, so a goal is never a stuck ball.
      const netBack = GOAL.depth * 0.9;
      if (ball.x < FIELD.left - netBack) {
        ball.x = FIELD.left - netBack;
        ball.vx = 0;
      }
      if (ball.x > FIELD.right + netBack) {
        ball.x = FIELD.right + netBack;
        ball.vx = 0;
      }
    }
    return event;
  }

  /** Let the closest eligible player take the ball when it is within reach. */
  function collect() {
    const ball = state.ball;
    if (ball.holder >= 0) return 0;
    if (ball.z > 26) return 0;
    let best = null;
    let bestD = PLAYER.touch;
    for (const p of players) {
      if (p.kickLock > 0) continue;
      const d = dist(p.x, p.y, ball.x, ball.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best) {
      ball.holder = best.index + best.team * TEAM_SIZE;
      ball.lastTouch = ball.holder;
      state.controlled = best.team === 0 ? best.index : state.controlled;
    }
    return 0;
  }

  function aiStep(dt) {
    const idle = state.idle;
    for (const p of players) {
      // The human's player is skipped only while the human is actually steering it; an
      // attract-mode or screenshot run has no hands, so the AI drives it like any other.
      if (!idle && p.team === 0 && p.index === state.controlled) continue;
      const ball = state.ball;
      // A carrier keeps the ball at its feet while it moves; the human's does this in humanStep.
      if (ball.holder === p.index + p.team * TEAM_SIZE) carry(p, dt);
      const mine = nearestOfTeam(p.team, ball.x, ball.y, false);
      const isMyTurn = mine.player === p;
      const home = homeFor(p, ball);
      if (p.isKeeper) {
        // Dive across the mouth, never out to the ball unless it is inside the box.
        const boxX = p.side > 0 ? FIELD.left + 168 : FIELD.right - 168;
        const insideBox = p.side > 0 ? ball.x < boxX : ball.x > boxX;
        if (ball.holder < 0 && insideBox && mine.player === p) {
          drivePlayer(p, ball.x, ball.y, dt, true);
          const d = dist(p.x, p.y, ball.x, ball.y);
          if (d < PLAYER.touch + 8) {
            const towards = p.side > 0 ? PITCH_MID + 220 : PITCH_MID - 220;
            const ev = kick(p, BALL.passPower * 0.9, 0.25, towards, PITCH_CY + between(next, -90, 90));
            return ev;
          }
        } else {
          drivePlayer(p, home.x, clamp(ball.y, PITCH_CY - GOAL.halfMouth * 0.92, PITCH_CY + GOAL.halfMouth * 0.92), dt, false);
        }
        continue;
      }

      if (isMyTurn) {
        // Chase the ball; if the ball is ours, dribble or pass toward the enemy goal.
        if (ball.holder === p.index + p.team * TEAM_SIZE) {
          const goalX = p.side > 0 ? FIELD.right + 60 : FIELD.left - 60;
          const toGoal = Math.abs(goalX - ball.x);
          const pressure = nearestOfTeam(1 - p.team, p.x, p.y, true);
          const pressed = pressure.distance < 62;
          if (pressed && toGoal > 210) {
            // Pass to the best-placed teammate ahead instead of losing it.
            let mate = null;
            let mateScore = -Infinity;
            for (const other of players) {
              if (other.team !== p.team || other === p || other.isKeeper) continue;
              const advance = other.side > 0 ? other.x : FIELD.width - other.x;
              const openness = nearestOfTeam(1 - p.team, other.x, other.y, false).distance;
              const score = advance + openness * 0.8;
              if (score > mateScore) {
                mateScore = score;
                mate = other;
              }
            }
            if (mate) {
              drivePlayer(p, ball.x, ball.y, dt, false);
              const d = dist(p.x, p.y, ball.x, ball.y);
              if (d < PLAYER.touch + 10) {
                return kick(p, BALL.passPower, 0.12, mate.x, mate.y);
              }
            }
          }
          drivePlayer(p, goalX, PITCH_CY + (ball.y - PITCH_CY) * 0.35, dt, true);
          const d = dist(p.x, p.y, ball.x, ball.y);
          if (d < PLAYER.touch + 6 && toGoal < 190) {
            // Aim away from the keeper: pick the corner it is furthest from.
            const keeper = players.find((k) => k.team === 1 - p.team && k.isKeeper);
            const topCorner = PITCH_CY - GOAL.halfMouth * 0.82;
            const bottomCorner = PITCH_CY + GOAL.halfMouth * 0.82;
            const keeperY = keeper ? keeper.y : PITCH_CY;
            const aim = Math.abs(keeperY - topCorner) > Math.abs(keeperY - bottomCorner) ? topCorner : bottomCorner;
            const jittered = aim + between(next, -12, 12);
            return kick(p, BALL.shotPower * 0.92, 0.2, goalX, jittered);
          }
        } else {
          drivePlayer(p, ball.x, ball.y, dt, nearestOfTeam(p.team, ball.x, ball.y, false).distance < 200);
        }
        continue;
      }

      // Off the ball: hold shape, shift toward the ball's side.
      const slotDepth = FORMATION[p.index].depth;
      const target = { x: home.x, y: home.y };
      if (state.ball.holder >= 0) {
        const holder = players[state.ball.holder];
        const holderSame = holder.team === p.team;
        if (holderSame) target.x += p.side * (30 + slotDepth * 120);
        else target.x -= p.side * 20;
      }
      drivePlayer(p, target.x, target.y, dt, slotDepth > 0.4 && dist(p.x, p.y, target.x, target.y) > 120);
    }
    return 0;
  }

  function humanStep(dt, input) {
    const p = state.controlled >= 0 ? players[state.controlled] : null;
    if (!p) return 0;
    const ball = state.ball;
    let tx = p.x;
    let ty = p.y;
    if (input.left) tx -= 200;
    if (input.right) tx += 200;
    if (input.up) ty -= 200;
    if (input.down) ty += 200;
    const moving = tx !== p.x || ty !== p.y;
    if (moving) drivePlayer(p, tx, ty, dt, input.sprint);
    else {
      p.vx = 0;
      p.vy = 0;
      p.stamina = Math.min(PLAYER.stamina, p.stamina + PLAYER.regen * dt);
      if (p.kickLock > 0) p.kickLock -= dt;
    }

    if (ball.holder === p.index + p.team * TEAM_SIZE) {
      carry(p, dt);
      if (input.kick) {
        chargeHeld = Math.min(1, chargeHeld + dt * 1.5);
      } else if (chargeHeld > 0.04) {
        const power = BALL.passPower + (BALL.shotPower - BALL.passPower) * chargeHeld;
        const loft = 0.1 + chargeHeld * 0.3;
        const aimX = p.x + Math.cos(p.facing) * 100;
        const aimY = p.y + Math.sin(p.facing) * 100;
        const ev = kick(p, power, loft, aimX, aimY);
        chargeHeld = 0;
        return ev;
      } else {
        chargeHeld = 0;
      }
    } else {
      chargeHeld = 0;
    }
    state.charge = chargeHeld;
    return 0;
  }

  function autoSwitch() {
    const ball = state.ball;
    if (ball.holder >= 0) {
      const holder = players[ball.holder];
      if (holder.team === 0 && !holder.isKeeper) {
        state.controlled = holder.index;
        return;
      }
      if (holder.team === 1) {
        // Run the nearest defender at the carrier.
        const mine = nearestOfTeam(0, ball.x, ball.y, true);
        state.controlled = mine.player ? mine.player.index : state.controlled;
        return;
      }
    } else {
      const mine = nearestOfTeam(0, ball.x, ball.y, true);
      state.controlled = mine.player ? mine.player.index : state.controlled;
    }
  }

  function step(dt, input) {
    let event = 0;
    if (state.messageTimer > 0) state.messageTimer -= dt;

    if (state.mode === MODE_OVER) return 0;

    if (state.mode === MODE_GOAL) {
      state.modeTimer -= dt;
      if (state.modeTimer <= 0) {
        const concededToRight = state.score[0] > state.score[1];
        kickoff(concededToRight ? -1 : 1);
      }
      return 0;
    }
    if (state.mode === MODE_HALFTIME) {
      state.modeTimer -= dt;
      if (state.modeTimer <= 0) {
        state.half = 2;
        state.clock = HALF;
        kickoff(1);
      }
      return EVENT_WHISTLE;
    }
    if (state.mode === MODE_KICKOFF) {
      state.modeTimer -= dt;
      // Everyone settles into shape while the restart counts down.
      for (const p of players) {
        const home = homeFor(p, state.ball);
        drivePlayer(p, home.x, home.y, dt, false);
      }
      autoSwitch();
      if (state.modeTimer <= 0) state.mode = MODE_PLAY;
      return 0;
    }

    // Play: clock runs, simulation advances.
    state.clock += dt;
    const previous = state.clock;
    autoSwitch();
    // A carried ball crossing the goal line is a goal too: dribbling it in counts.
    event |= tryGoal();
    if (event & EVENT_GOAL) return event;
    if (!state.idle) event |= humanStep(dt, input || {});
    event |= aiStep(dt);
    event |= collect();
    event |= borrowBall(dt);
    if (state.charge === undefined) state.charge = 0;

    if (state.clock >= HALF && state.half === 1 && previous < HALF) {
      state.mode = MODE_HALFTIME;
      state.modeTimer = 2.4;
      note('HALF TIME', 2.4);
      return event | EVENT_WHISTLE;
    }
    if (state.clock >= FULL) {
      event |= endMatch();
      return event;
    }
    return event;
  }

  return { state, step, kickoff, homeFor };
}
