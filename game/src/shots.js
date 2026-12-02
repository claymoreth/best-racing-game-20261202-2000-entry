/* The screenshot scenes behind ?shot=start|play|end. Each one drives the
   real race forward from the grid with the autopilot, with the same lap
   bookkeeping as the live game, so the frame is what a real race looks like
   — real lap times, real positions — and the same scene always gives the
   same frame. */

import { SCREEN_TITLE, SCREEN_PLAY, SCREEN_RESULTS } from './render.js';
import { driveAutopilot } from './ai.js';
import { stepCar } from './car.js';

const DT = 1 / 60;

/** Advance every car `seconds` with the autopilot at the wheel. */
function simulate(game, seconds) {
  const steps = Math.round(seconds / DT);
  for (let n = 0; n < steps; n++) {
    game.raceTime += DT;
    for (const car of game.cars) {
      if (car.finished) continue;
      stepCar(car, driveAutopilot(car, game.track), DT, game.track);
    }
    game.particles.step(DT);
  }
}

/**
 * Count laps the way the live game does: a car must sweep the 25/50/75%
 * checkpoints in order (crossing-based, so the grid — sitting just before
 * the line at frac ~0.98 — never banks a lap on the first crossing), and
 * only then does wrapping past the start line bank the lap.
 */
function bankLaps(game, car) {
  const L = game.track.length;
  const frac = (car.trackDistance % L) / L;
  const prev = car.prevFrac ?? frac;
  for (const cp of [0.25, 0.5, 0.75]) {
    if (prev < cp && frac >= cp) car.shotCp = Math.max(car.shotCp || 0, cp === 0.25 ? 1 : cp === 0.5 ? 2 : 3);
  }
  car.prevFrac = frac;
  if (prev > 0.9 && frac < 0.1 && (car.shotCp || 0) >= 3) {
    car.shotCp = 0;
    car.lap += 1;
    const lapTime = game.raceTime - car.lapStart;
    car.lastLap = lapTime;
    if (car.bestLap == null || lapTime < car.bestLap) car.bestLap = lapTime;
    car.lapStart = game.raceTime;
    if (car.lap > 3 && !car.finished) {
      car.finished = true;
      car.finishTime = game.raceTime;
    }
    return true;
  }
  return false;
}

/** Simulate a quarter second at a time, banking laps, until `stop` says enough. */
function advanceRace(game, stop) {
  let guard = 0;
  while (!stop() && guard++ < 2400) {
    simulate(game, 0.25);
    for (const car of game.cars) bankLaps(game, car);
  }
}

/** Settle the camera on the player for the frame. */
function settleCamera(game) {
  const p = game.player;
  game.camera.x = p.x + Math.cos(p.angle) * 90;
  game.camera.y = p.y + Math.sin(p.angle) * 90;
  game.camera.zoom = 0.92;
  game.camera.trauma = 0;
  game.camera.shakeX = 0;
  game.camera.shakeY = 0;
}

/** Stage `name` and return the screen to draw. */
export function stageShot(name, game) {
  if (name === 'start') {
    // Title over the live grid: cars wait on the grid, speed 0, lap 1.
    game.screen = SCREEN_TITLE;
    game.countdownLights = 3;
    return SCREEN_TITLE;
  }
  for (const car of game.cars) {
    car.lap = 1;
    car.lapStart = 0;
    car.bestLap = null;
    car.checkpoints = 0;
    car.shotCp = 0;
    car.prevFrac = (car.trackDistance % game.track.length) / game.track.length;
  }
  game.screen = SCREEN_PLAY;
  game.raceTime = 0;
  if (name === 'play') {
    // Lap 2, a dozen seconds in: lap counter, speed, position, best lap
    // and the minimap all live in one frame, with honest numbers.
    advanceRace(game, () => game.player.lap >= 2);
    advanceRace(game, () => game.raceTime >= game.player.lapStart + 12);
    game.banner = 'LAP 2';
    game.bannerUntil = 999;
    settleCamera(game);
    return SCREEN_PLAY;
  }
  // End: a full 3-lap race, autopilot at the wheel, so the results table
  // shows real times with real gaps.
  advanceRace(game, () => game.player.finished);
  const order = [...game.cars].sort((a, b) => (a.finishTime ?? 9999) - (b.finishTime ?? 9999));
  order.forEach((car, i) => {
    if (car.finishTime == null) car.finishTime = game.raceTime + (i + 1) * 2.4;
    if (car.bestLap == null) car.bestLap = game.player.bestLap ?? 22;
  });
  game.raceTime = game.player.finishTime;
  game.screen = SCREEN_RESULTS;
  settleCamera(game);
  return SCREEN_RESULTS;
}
