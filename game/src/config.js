// Kickline Arena — every tuning number, colour and label in one place.
// The pitch is a fixed 1280x720 logical area; the renderer scales it to the window,
// so no rule below depends on the screen size.

export const FIELD = {
  width: 1280,
  height: 720,
  // Stands hug the top and bottom; the turf lives between them.
  standTop: 86,
  standBottom: 634,
  // Turf rectangle (touchlines).
  left: 56,
  top: 118,
  right: 1224,
  bottom: 602,
};

export const GOAL = {
  // The mouth spans this many pixels either side of the halfway line.
  halfMouth: 74,
  // Ball is only a goal when it crosses the goal line lower than this.
  bar: 58,
  depth: 26,
  post: 6,
};

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A half lasts this many seconds of match clock; 45 + 45 minutes, a minute a second. */
export const HALF = 45;
export const FULL = 90;

export const PLAYER = {
  radius: 13,
  walk: 168,
  sprint: 244,
  stamina: 100,
  drain: 15,
  regen: 9,
  /** How close a player must be to nudge the ball (dribble touch). */
  touch: 17,
  /** Seconds after kicking that the kicker cannot re-collect the ball. */
  kickLock: 0.35,
  turn: 12,
};

export const BALL = {
  radius: 8,
  gravity: 560,
  bounce: 0.52,
  /** Ground friction applied per second of rolling. */
  friction: 0.62,
  /** Minimum speed the ball keeps while possessed by nobody (pure stop otherwise). */
  minRoll: 18,
  /** Power scale for a charged shot at full hold. */
  shotPower: 640,
  passPower: 350,
  /** loft applied on a charged shot, as a fraction of power. */
  loft: 0.34,
};

/** Players per side including the goalkeeper. */
export const TEAM_SIZE = 5;

export const TEAMS = [
  {
    name: 'SIGNAL FC',
    short: 'SGN',
    kit: '#f2c94c',
    trim: '#20232b',
    shorts: '#20232b',
    crowd: '#c9a53a',
    side: 1,
  },
  {
    name: 'HARBOUR XI',
    short: 'HBR',
    kit: '#4fc3f7',
    trim: '#0e2233',
    shorts: '#0e2233',
    crowd: '#3d9fd4',
    side: -1,
  },
];

export const PALETTE = {
  backdrop: '#101318',
  sky: '#161b24',
  turf: '#2f7d3a',
  turfDark: '#2a6f34',
  turfLine: '#e8f2e4',
  shadow: 'rgba(0,0,0,0.34)',
  panel: '#171c26',
  panelEdge: '#2b3344',
  text: '#f2f5f9',
  muted: '#8b93a3',
  accent: '#f2c94c',
  danger: '#e5534b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the match result is kept between visits (this browser only). */
export const RESULT_KEY = 'kickline.lastresult';

/** Sound on/off lives here too. */
export const SOUND_KEY = 'kickline.sound';
