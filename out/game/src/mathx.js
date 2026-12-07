// Vector and scalar helpers kept tiny and allocation-free.

export function clamp(value, lo, hi) {
  return value < lo ? lo : value > hi ? hi : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function len(x, y) {
  return Math.hypot(x, y);
}

/** Distance between two points; Infinity-safe for equal points. */
export function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** A unit-length angle (radians) pointing from (ax,ay) to (bx,by); 0 when they coincide. */
export function angleTo(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  if (dx === 0 && dy === 0) return 0;
  return Math.atan2(dy, dx);
}

/** Shortest signed difference b-a normalised to [-PI, PI]. */
export function angleDiff(a, b) {
  let diff = (b - a) % (Math.PI * 2);
  if (diff < -Math.PI) diff += Math.PI * 2;
  if (diff > Math.PI) diff -= Math.PI * 2;
  return diff;
}

/** Move `current` toward `target` by at most `step` radians, taking the shorter way around. */
export function approachAngle(current, target, step) {
  const diff = angleDiff(current, target);
  if (Math.abs(diff) <= step) return target;
  return current + Math.sign(diff) * step;
}

export function smooth(current, target, t, dt) {
  const factor = 1 - Math.pow(1 - t, dt * 60);
  return current + (target - current) * factor;
}
