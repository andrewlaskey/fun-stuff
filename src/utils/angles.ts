/** Signed smallest rotation (radians, in [-PI, PI]) that takes `from` to `to`. */
export function shortestAngleDelta(from: number, to: number): number {
  const delta = to - from;
  return Math.atan2(Math.sin(delta), Math.cos(delta));
}

/**
 * Turn `current` toward `target` the short way round, easing out as it closes in.
 *
 * The `minSpeed` term means it actually arrives rather than trailing behind
 * forever, so a target moving slower than `minSpeed` (rad/s) is tracked exactly.
 */
export function approachAngle(
  current: number,
  target: number,
  deltaTime: number,
  easeRate: number = 6,
  minSpeed: number = 0.5
): number {
  const delta = shortestAngleDelta(current, target);
  const distance = Math.abs(delta);
  const step =
    distance * (1 - Math.exp(-easeRate * deltaTime)) + minSpeed * deltaTime;
  return current + Math.sign(delta) * Math.min(step, distance);
}
