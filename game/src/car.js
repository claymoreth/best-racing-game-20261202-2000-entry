/* One racing car: position, heading, speed and the arcade physics that make
   it feel like a car — grip that falls away when you drift, brakes that bite
   before a corner, grass that drags. Player and AI share this body. */

import { CAR_TUNING, RACE } from './config.js';
import { nearestSample, lateralOffset, surfaceAt, TRACK_WIDTH } from './track.js';

export function makeCar(driver, x, y, angle, trackDistance) {
  return {
    driver,
    x, y, angle,
    speed: 0,
    vx: 0, vy: 0,
    trackDistance,
    sampleHint: 0,
    lap: 1,
    checkpoints: 0,
    finished: false,
    finishTime: null,
    lapStart: 0,
    lastLap: null,
    bestLap: null,
    offTrack: false,
    drifting: false,
    driftCharge: 0,
    prevDrift: false,
    boostPower: 0,
    boostTime: 0,
    scraping: false,
    spin: 0,
    color: driver.color,
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Step one car for `dt` seconds. `ctrl` is {throttle, brake, steer, drift}
 * in -1..1. Returns events the game turns into feedback: drifted, scraped.
 */
export function stepCar(car, ctrl, dt, track) {
  const t = CAR_TUNING;
  const events = { drifted: false, scraped: false };

  const near = nearestSample(track, car.x, car.y, car.sampleHint);
  car.sampleHint = near.index;
  const surface = surfaceAt(track, car.x, car.y, near.index);
  car.offTrack = surface !== 'asphalt';
  const gripScale = surface === 'asphalt' ? 1 : surface === 'sand' ? RACE.sandGrip : RACE.offTrackGrip;

  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  const forwardSpeed = car.vx * forwardX + car.vy * forwardY;

  // Longitudinal: throttle, brake, drag, surface drag.
  let accel = 0;
  if (ctrl.throttle > 0) accel += t.accel * ctrl.throttle * car.driver.nerve;
  if (ctrl.brake > 0) {
    accel -= forwardSpeed > 5 ? t.brake * ctrl.brake : -t.reverseAccel * ctrl.brake;
  }
  accel -= forwardSpeed * t.drag * 0.35;
  if (car.offTrack) accel -= forwardSpeed * 0.9;

  const top = t.maxSpeed * car.driver.topSpeed / 640 * gripScale;

  // Drift-charge boost: holding a drift builds charge; letting go of the
  // handbrake spends it as a burst. The corner becomes a risk/reward call.
  const driftingNow = ctrl.drift && Math.abs(forwardSpeed) > 180 && Math.abs(ctrl.steer) > 0.25;
  if (driftingNow) {
    car.driftCharge = Math.min(1, (car.driftCharge || 0) + dt * 0.45);
  } else {
    if ((car.driftCharge || 0) > 0.35 && car.prevDrift) {
      car.boostPower = car.driftCharge;
      car.boostTime = 0.9;
      events.boosted = true;
    }
    car.driftCharge = 0;
  }
  car.prevDrift = driftingNow;
  if (car.boostTime > 0) {
    accel += 520 * car.boostPower;
    car.boostTime -= dt;
  }

  let nextForward = forwardSpeed + accel * dt;
  if (nextForward > top * (car.boostTime > 0 ? 1.12 : 1)) nextForward = top * (car.boostTime > 0 ? 1.12 : 1);
  if (nextForward < -t.maxReverse) nextForward = -t.maxReverse;

  // Steering: sharper at low speed, numb at the top end; drift loosens grip.
  const speedFactor = clamp(Math.abs(forwardSpeed) / 260, 0, 1);
  const steerAuthority = t.turnRate * (1.15 - 0.65 * speedFactor);
  const steerSign = forwardSpeed >= 0 ? 1 : -1;
  car.angle += ctrl.steer * steerAuthority * steerSign * dt * (0.55 + 0.45 * speedFactor);
  if (ctrl.drift && Math.abs(forwardSpeed) > 180) {
    car.angle += ctrl.steer * 0.9 * dt * steerSign;
  }

  // Rebuild velocity: keep the forward part, bleed the sideways part by grip.
  const newForwardX = Math.cos(car.angle);
  const newForwardY = Math.sin(car.angle);
  const rightX = -newForwardY;
  const rightY = newForwardX;
  let lateral = car.vx * rightX + car.vy * rightY;
  const grip = (ctrl.drift ? t.driftGrip : t.grip) * gripScale;
  lateral *= Math.exp(-grip * dt);
  car.drifting = driftingNow;
  if (car.drifting) events.drifted = true;

  car.vx = newForwardX * nextForward + rightX * lateral;
  car.vy = newForwardY * nextForward + rightY * lateral;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Soft wall: past the kerb the car scrapes back onto the road.
  const after = nearestSample(track, car.x, car.y, car.sampleHint);
  car.sampleHint = after.index;
  const lat = lateralOffset(track, after.index, car.x, car.y);
  const limit = TRACK_WIDTH / 2 + 46;
  if (Math.abs(lat) > limit) {
    const p = track.points[after.index];
    const tan = track.tangents[after.index];
    const nx = -tan[1];
    const ny = tan[0];
    const push = Math.abs(lat) - limit;
    const sign = lat > 0 ? 1 : -1;
    car.x -= nx * sign * push;
    car.y -= ny * sign * push;
    const intoWall = car.vx * nx * sign + car.vy * ny * sign;
    if (intoWall > 0) {
      car.vx -= nx * sign * intoWall * 1.4;
      car.vy -= ny * sign * intoWall * 1.4;
      car.speed = Math.hypot(car.vx, car.vy);
      car.scraping = true;
      events.scraped = true;
    }
  } else {
    car.scraping = false;
  }

  car.speed = Math.hypot(car.vx, car.vy);

  // Track progress: sample index * step, unwrapped across the start line.
  const s = after.index * track.step;
  const prev = car.trackDistance % track.length;
  let ds = s - prev;
  if (ds > track.length / 2) ds -= track.length;
  if (ds < -track.length / 2) ds += track.length;
  car.trackDistance += ds;
  return events;
}

/** Push two overlapping cars apart and trade a little speed. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 34;
  if (d >= min || d === 0) return false;
  const nx = dx / d;
  const ny = dy / d;
  const push = (min - d) / 2;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    const j = -rel * 0.4;
    a.vx -= nx * j;
    a.vy -= ny * j;
    b.vx += nx * j;
    b.vy += ny * j;
  }
  return true;
}

export function kmh(car) {
  return Math.round(Math.hypot(car.vx, car.vy) * RACE.displayScale);
}
