/* The rival drivers. Perceive → decide → steer, per the game-ai pattern:
   each AI looks at the road ahead (curvature + the car in front), picks a
   target speed, then steers at a point down the centreline. No AI reads the
   player's live position to cheat — it races its own line, with a little
   rubber-banding so the field stays close for the whole race. */

import { maxCurveAhead, pointAt, tangentAt } from './track.js';

/** Per-driver racing line offset, so rivals do not stack on one groove. */
export function aiLaneOffset(driver) {
  if (driver.id === 'bayu') return -26;
  if (driver.id === 'sari') return 24;
  return 0;
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Control output {throttle, brake, steer, drift} for an AI car. `race` gives
 * the player car (for gentle rubber-banding) and the elapsed race clock.
 */
export function driveAi(car, track, race) {
  const lookAhead = 150 + car.speed * 0.42;
  const target = pointAt(track, car.trackDistance + lookAhead);
  const tan = tangentAt(track, car.trackDistance + lookAhead);
  const lane = aiLaneOffset(car.driver);
  const tx = target[0] - tan[1] * lane;
  const ty = target[1] + tan[0] * lane;
  const desired = Math.atan2(ty - car.y, tx - car.x);
  const steer = Math.max(-1, Math.min(1, angleDiff(desired, car.angle) * 2.4));

  // Brake early for the bend ahead: the faster the corner, the earlier.
  const bend = maxCurveAhead(track, car.trackDistance, 320 + car.speed * 0.5);
  let targetSpeed = 620 * (car.driver.topSpeed / 640);
  if (bend > 0.10) targetSpeed = 300 * car.driver.corner;
  else if (bend > 0.055) targetSpeed = 420 * car.driver.corner;
  else if (bend > 0.028) targetSpeed = 520 * car.driver.corner;

  // Rubber band: a rival far behind the player finds a little extra pace,
  // one far ahead eases off, so the field stays close to the end.
  if (race && race.player) {
    const gap = race.player.trackDistance - car.trackDistance;
    if (gap > 500) targetSpeed *= 1.07;
    else if (gap < -700) targetSpeed *= 0.96;
  }

  const speed = Math.hypot(car.vx, car.vy);
  const throttle = speed < targetSpeed ? 1 : 0;
  const brake = speed > targetSpeed + 24 ? 1 : 0;
  // Rivals drift-charge the sharper bends too: a drift held through the
  // corner pays out as a boost on exit, same as the player's.
  const drift = bend > 0.055 && speed > 300 && car.driver.nerve >= 0.92;
  return { throttle, brake, steer, drift };
}

/** Autopilot for the player car in screenshot scenes and attract mode. */
export function driveAutopilot(car, track) {
  return driveAi(car, track, null);
}
