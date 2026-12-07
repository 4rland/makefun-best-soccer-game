// Drawing only: match state in, pixels out. The 1280x720 playfield is scaled to fit the
// window and centred, the margin filled with the backdrop colour. Flat rectangles, arcs and
// circles, canvas text for the scoreboard; text that carries a number is rebuilt only when
// the number changes, so a frame allocates nothing.
import {
  BALL,
  FIELD,
  FONT,
  GOAL,
  PALETTE,
  PLAYER,
  TEAMS,
} from './config.js';
import { MODE_GOAL, MODE_HALFTIME, MODE_KICKOFF, MODE_OVER } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

const STAND_ROWS = 4;
const CROWD_DOT = 7;

function createCrowd(next) {
  const dots = [];
  const bands = [
    { y: FIELD.standTop - 66, h: 74 },
    { y: FIELD.standBottom + 4, h: 74 },
  ];
  for (const band of bands) {
    for (let row = 0; row < STAND_ROWS; row += 1) {
      const y = band.y + row * (band.h / STAND_ROWS) + 8;
      for (let x = 18; x < FIELD.width - 8; x += CROWD_DOT + 6) {
        dots.push({
          x: x + next() * 5,
          y: y + next() * 4,
          home: row,
          phase: next() * Math.PI * 2,
          team: next() < 0.5 ? 0 : 1,
        });
      }
    }
  }
  return dots;
}

function cachedText(prefix) {
  let last = null;
  let text = '';
  return (value) => {
    if (value !== last) {
      last = value;
      text = prefix + value;
    }
    return text;
  };
}

export function createRenderer(canvas, next) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const crowd = createCrowd(next);
  const scoreLabel = cachedText('');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  resize();
  window.addEventListener('resize', resize);

  function text(value, x, y, size, color, align = 'center', weight = 600) {
    context.font = `${weight} ${size}px ${FONT}`;
    context.textAlign = align;
    context.textBaseline = 'middle';
    context.fillStyle = color;
    context.fillText(value, x, y);
  }

  function drawStand() {
    context.fillStyle = PALETTE.sky;
    context.fillRect(0, 0, FIELD.width, FIELD.standTop);
    context.fillRect(0, FIELD.standBottom, FIELD.width, FIELD.height - FIELD.standBottom);
    for (const band of [
      { y: 6, h: FIELD.standTop - 12 },
      { y: FIELD.standBottom + 6, h: FIELD.height - FIELD.standBottom - 12 },
    ]) {
      context.fillStyle = '#1b2130';
      context.fillRect(0, band.y, FIELD.width, band.h);
    }
  }

  function drawCrowd(clock, goalFlash) {
    for (const dot of crowd) {
      const jump = goalFlash > 0 ? Math.max(0, Math.sin(clock * 12 + dot.phase)) * 9 * goalFlash : 0;
      const sway = Math.sin(clock * 2.2 + dot.phase) * 1.2;
      context.fillStyle = TEAMS[dot.team].crowd;
      context.globalAlpha = goalFlash > 0 ? 0.95 : 0.66;
      context.fillRect(dot.x + sway, dot.y - jump, CROWD_DOT, CROWD_DOT);
    }
    context.globalAlpha = 1;
  }

  function drawPitch() {
    const w = FIELD.right - FIELD.left;
    const h = FIELD.bottom - FIELD.top;
    context.fillStyle = PALETTE.turf;
    context.fillRect(FIELD.left, FIELD.top, w, h);
    // Mowed stripes.
    const stripes = 10;
    for (let i = 0; i < stripes; i += 1) {
      if (i % 2 === 0) continue;
      context.fillStyle = PALETTE.turfDark;
      context.fillRect(FIELD.left + (w / stripes) * i, FIELD.top, w / stripes, h);
    }
    context.strokeStyle = PALETTE.turfLine;
    context.globalAlpha = 0.72;
    context.lineWidth = 3;
    context.strokeRect(FIELD.left, FIELD.top, w, h);

    // Halfway line and centre circle.
    const midX = (FIELD.left + FIELD.right) / 2;
    const midY = (FIELD.top + FIELD.bottom) / 2;
    context.beginPath();
    context.moveTo(midX, FIELD.top);
    context.lineTo(midX, FIELD.bottom);
    context.stroke();
    context.beginPath();
    context.arc(midX, midY, 74, 0, Math.PI * 2);
    context.stroke();
    context.beginPath();
    context.arc(midX, midY, 4, 0, Math.PI * 2);
    context.fillStyle = PALETTE.turfLine;
    context.fill();

    // Penalty boxes and six-yard boxes, both ends.
    for (const side of [-1, 1]) {
      const goalLine = side > 0 ? FIELD.left : FIELD.right;
      const dir = side > 0 ? 1 : -1;
      const boxW = 168;
      const boxH = 280;
      context.strokeRect(goalLine, midY - boxH / 2, dir * boxW, boxH);
      context.strokeRect(goalLine, midY - 90, dir * 64, 180);
      context.beginPath();
      context.arc(goalLine + dir * 108, midY, 56, side > 0 ? -Math.PI / 2.6 : Math.PI - Math.PI / 2.6, side > 0 ? Math.PI / 2.6 : Math.PI + Math.PI / 2.6);
      context.stroke();
    }
    // Corner arcs.
    for (const [cx, cy, a0] of [
      [FIELD.left, FIELD.top, 0],
      [FIELD.right, FIELD.top, Math.PI / 2],
      [FIELD.right, FIELD.bottom, Math.PI],
      [FIELD.left, FIELD.bottom, -Math.PI / 2],
    ]) {
      context.beginPath();
      context.arc(cx, cy, 14, a0, a0 + Math.PI / 2);
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  function drawGoal(side) {
    const goalLine = side > 0 ? FIELD.left : FIELD.right;
    // The net hangs outside the pitch, behind the goal line, the way it does on a real ground.
    const dir = side > 0 ? -1 : 1;
    const midY = (FIELD.top + FIELD.bottom) / 2;
    const mouthTop = midY - GOAL.halfMouth;
    const mouthBottom = midY + GOAL.halfMouth;
    const depth = GOAL.depth * 1.6 * dir;
    // Net: a grid behind the line, sloping away from the pitch.
    context.strokeStyle = 'rgba(240,246,255,0.42)';
    context.lineWidth = 1;
    for (let i = 0; i <= 6; i += 1) {
      const y = mouthTop + ((mouthBottom - mouthTop) / 6) * i;
      context.beginPath();
      context.moveTo(goalLine, y);
      context.lineTo(goalLine + depth, y);
      context.stroke();
    }
    for (let i = 0; i <= 4; i += 1) {
      const x = goalLine + (depth / 4) * i;
      context.beginPath();
      context.moveTo(x, mouthTop);
      context.lineTo(x, mouthBottom);
      context.stroke();
    }
    // Posts and crossbar drawn thick so they read at a distance.
    context.strokeStyle = '#f4f7fb';
    context.lineWidth = 6;
    context.beginPath();
    context.moveTo(goalLine, mouthTop);
    context.lineTo(goalLine, mouthBottom);
    context.stroke();
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(goalLine + depth, mouthTop);
    context.lineTo(goalLine + depth, mouthBottom);
    context.stroke();
    context.beginPath();
    context.moveTo(goalLine, mouthTop);
    context.lineTo(goalLine + depth, mouthTop);
    context.stroke();
    context.beginPath();
    context.moveTo(goalLine, mouthBottom);
    context.lineTo(goalLine + depth, mouthBottom);
    context.stroke();
  }

  function drawPlayer(p, controlled) {
    const team = TEAMS[p.team];
    // Shadow on the turf.
    context.fillStyle = PALETTE.shadow;
    context.beginPath();
    context.ellipse(p.x + 2, p.y + PLAYER.radius * 0.55, PLAYER.radius * 0.95, PLAYER.radius * 0.52, 0, 0, Math.PI * 2);
    context.fill();
    // Legs.
    context.strokeStyle = team.shorts;
    context.lineWidth = 5;
    const stride = Math.sin(p.x * 0.2 + p.y * 0.1) * 6;
    context.beginPath();
    context.moveTo(p.x - 4, p.y + 4);
    context.lineTo(p.x - 4 - stride * 0.4, p.y + 13);
    context.moveTo(p.x + 4, p.y + 4);
    context.lineTo(p.x + 4 + stride * 0.4, p.y + 13);
    context.stroke();
    // Torso and head.
    context.fillStyle = team.kit;
    context.beginPath();
    context.arc(p.x, p.y, PLAYER.radius, 0, Math.PI * 2);
    context.fill();
    context.lineWidth = p.isKeeper ? 3 : 2;
    context.strokeStyle = p.isKeeper ? '#ffffff' : team.trim;
    context.stroke();
    context.fillStyle = team.trim;
    context.beginPath();
    context.arc(p.x, p.y - 2, PLAYER.radius * 0.34, 0, Math.PI * 2);
    context.fill();
    // Shirt number.
    context.fillStyle = team.trim;
    context.font = `700 11px ${FONT}`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(String(p.index + 1), p.x, p.y + 4);

    if (controlled) {
      // Indicator ring under the player the human is driving.
      context.strokeStyle = PALETTE.accent;
      context.lineWidth = 3;
      context.beginPath();
      context.ellipse(p.x, p.y + 10, PLAYER.radius + 8, (PLAYER.radius + 8) * 0.56, 0, 0, Math.PI * 2);
      context.stroke();
    }
  }

  function drawBall(ball) {
    // Shadow stays on the turf; the ball is lifted by its height.
    context.fillStyle = PALETTE.shadow;
    context.beginPath();
    context.ellipse(ball.x + 3, ball.y + 4, BALL.radius + 1, (BALL.radius + 1) * 0.6, 0, 0, Math.PI * 2);
    context.fill();
    const lift = ball.z * 0.55;
    context.fillStyle = '#f7fafc';
    context.beginPath();
    context.arc(ball.x, ball.y - lift, BALL.radius + ball.z * 0.03, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#20232b';
    context.lineWidth = 1.5;
    context.stroke();
    // A couple of pentagon dots so the ball reads as a ball.
    context.fillStyle = '#20232b';
    for (let i = 0; i < 3; i += 1) {
      const a = ball.spin + (i * Math.PI * 2) / 3;
      context.beginPath();
      context.arc(ball.x + Math.cos(a) * 4, ball.y - lift + Math.sin(a) * 4, 1.7, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawHud(state, goalFlash) {
    // Scoreboard: a dark bar top centre with both kits, the score and the clock.
    const midX = FIELD.width / 2;
    const barW = 520;
    const barH = 58;
    const top = 14;
    context.fillStyle = PALETTE.panel;
    context.globalAlpha = 0.94;
    context.fillRect(midX - barW / 2, top, barW, barH);
    context.globalAlpha = 1;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(midX - barW / 2, top, barW, barH);

    for (const team of [0, 1]) {
      const x = midX + (team === 0 ? -1 : 1) * (barW / 2 - 60);
      context.fillStyle = TEAMS[team].kit;
      context.beginPath();
      context.arc(x - 34, top + barH / 2, 12, 0, Math.PI * 2);
      context.fill();
    }
    text(`${TEAMS[0].short} ${state.score[0]}`, midX - 96, top + barH / 2, 22, PALETTE.text, 'center', 700);
    text(`${state.score[1]} ${TEAMS[1].short}`, midX + 96, top + barH / 2, 22, PALETTE.text, 'center', 700);
    const shown = Math.floor(state.clock);
    const mm = String(Math.floor(shown / 60)).padStart(2, '0');
    const ss = String(shown % 60).padStart(2, '0');
    text(`${mm}:${ss}`, midX, top + barH / 2, 20, PALETTE.accent, 'center', 700);

    // Stamina bar bottom-left for the human's player.
    const p = state.controlled >= 0 ? state.players[state.controlled] : null;
    if (p) {
      const w = 190;
      const h = 10;
      const x = 20;
      const y = FIELD.height - 34;
      context.fillStyle = PALETTE.panel;
      context.fillRect(x - 6, y - 21, w + 12, h + 30);
      text('STAMINA', x, y - 12, 11, PALETTE.muted, 'left', 700);
      context.fillStyle = '#2b3344';
      context.fillRect(x, y, w, h);
      context.fillStyle = p.stamina > 35 ? '#60d394' : PALETTE.danger;
      context.fillRect(x, y, w * (p.stamina / PLAYER.stamina), h);
    }

    // Charge meter while the human holds the kick button.
    if (state.charge > 0.02) {
      const w = 190;
      const x = FIELD.width - w - 20;
      const y = FIELD.height - 34;
      text('KICK', x, y - 12, 11, PALETTE.muted, 'left', 700);
      context.fillStyle = '#2b3344';
      context.fillRect(x, y, w, 10);
      context.fillStyle = PALETTE.accent;
      context.fillRect(x, y, w * Math.min(1, state.charge), 10);
    }

    // Message banner (kick-off, goals, half time).
    if (state.messageTimer > 0) {
      const alpha = Math.min(1, state.messageTimer * 1.6);
      context.globalAlpha = alpha;
      context.fillStyle = 'rgba(12,15,20,0.82)';
      const w = Math.max(340, state.message.length * 21);
      context.fillRect(midX - w / 2, FIELD.height / 2 - 46, w, 76);
      context.globalAlpha = alpha;
      text(state.message, midX, FIELD.height / 2 - 8, 30, PALETTE.accent, 'center', 800);
      context.globalAlpha = 1;
    }

    if (state.mode === MODE_OVER) {
      const [a, b] = state.score;
      context.fillStyle = 'rgba(10,13,18,0.72)';
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      text('FULL TIME', FIELD.width / 2, FIELD.height / 2 - 92, 64, PALETTE.text, 'center', 800);
      text(`${TEAMS[0].name}  ${a} — ${b}  ${TEAMS[1].name}`, FIELD.width / 2, FIELD.height / 2 - 20, 30, PALETTE.accent, 'center', 700);
      text(a === b ? 'Honours even — the points are shared.' : `${a > b ? TEAMS[0].name : TEAMS[1].name} take the points.`, FIELD.width / 2, FIELD.height / 2 + 30, 20, PALETTE.muted, 'center', 500);
      text('Press SPACE to play again', FIELD.width / 2, FIELD.height / 2 + 86, 18, PALETTE.text, 'center', 600);
    }
  }

  function drawTitle(state, clock) {
    context.fillStyle = 'rgba(10,13,18,0.62)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    text('KICKLINE ARENA', FIELD.width / 2, FIELD.height / 2 - 110, 66, PALETTE.text, 'center', 800);
    text('A five-a-side football night under the floodlights', FIELD.width / 2, FIELD.height / 2 - 52, 22, PALETTE.muted, 'center', 500);
    text('WASD / arrows move   ·   SPACE hold to shoot, tap to pass   ·   SHIFT sprint', FIELD.width / 2, FIELD.height / 2 + 16, 19, PALETTE.text, 'center', 600);
    text('Press SPACE to kick off', FIELD.width / 2, FIELD.height / 2 + 78, 22, PALETTE.accent, 'center', 700);
    // Idle players warming up behind the overlay.
    for (const p of state.players) drawPlayer(p, false);
    drawBall(state.ball);
  }

  function draw(state, extras) {
    const goalFlash = extras.goalFlash;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);

    drawStand();
    drawCrowd(extras.clock, goalFlash);
    drawPitch();
    drawGoal(1);
    drawGoal(-1);
    // Players behind the ball, keeper included.
    const controlled = extras.screen === SCREEN_PLAY || extras.screen === SCREEN_TITLE ? state.controlled : -1;
    for (const p of state.players) drawPlayer(p, state.controlled === p.index && controlled >= 0);
    drawBall(state.ball);

    if (extras.screen === SCREEN_TITLE) {
      drawTitle(state, extras.clock);
      return;
    }
    drawHud(state, goalFlash);
  }

  return { draw, resize };
}