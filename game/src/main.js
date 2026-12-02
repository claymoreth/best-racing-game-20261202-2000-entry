/* SENJA COAST GP — the race controller. Owns the screens (title → countdown
   → race → results), the lap and position rules, the camera, and the frame
   loop. Physics live in car.js, rivals in ai.js, drawing in render.js. */

import { RACE, DRIVERS, KEYS, WORLD } from './config.js';
import { buildTrack, buildDecor, pointAt, tangentAt } from './track.js';
import { makeCar, stepCar, collideCars } from './car.js';
import { driveAi, driveAutopilot } from './ai.js';
import { makeInput } from './input.js';
import { makeAudio } from './audio.js';
import { makeParticles } from './particles.js';
import {
  SCREEN_TITLE, SCREEN_COUNTDOWN, SCREEN_PLAY, SCREEN_RESULTS, SCREEN_PAUSE,
  prerenderWorld, drawFrame,
} from './render.js';
import { stageShot } from './shots.js';

const CHECKPOINTS = [0.25, 0.5, 0.75];

export function createGame(canvas) {
  const track = buildTrack();
  const decor = buildDecor(track);
  const worldCanvas = prerenderWorld(track, decor, WORLD);
  const game = {
    canvas,
    ctx: canvas.getContext('2d'),
    track,
    decor,
    worldCanvas,
    world: WORLD,
    race: RACE,
    cars: [],
    player: null,
    screen: SCREEN_TITLE,
    raceTime: 0,
    countdownLeft: RACE.countdownSeconds,
    countdownLights: 0,
    camera: { x: 0, y: 0, zoom: 1, shakeX: 0, shakeY: 0, trauma: 0 },
    banner: null,
    bannerUntil: 0,
    particles: makeParticles(),
    input: makeInput(),
    audio: makeAudio(),
    attract: false,
    shotMode: null,
    lastTick: 0,
    finishedCount: 0,
  };
  game.input.attach();
  placeCarsOnGrid(game);
  game.camera.x = game.player.x;
  game.camera.y = game.player.y;
  return game;
}

function placeCarsOnGrid(game) {
  const { track } = game;
  const start = pointAt(track, 0);
  const tan = tangentAt(track, 0);
  const nx = -tan[1];
  const ny = tan[0];
  // Grid: two rows ahead of the line, player last so overtaking matters.
  const order = [DRIVERS[1], DRIVERS[2], DRIVERS[3], DRIVERS[0]];
  game.cars = order.map((driver, i) => {
    const row = Math.floor(i / 2);
    const side = i % 2 === 0 ? -1 : 1;
    const back = 46 + row * 52;
    const x = start[0] - tan[0] * back + nx * side * 30;
    const y = start[1] - tan[1] * back + ny * side * 30;
    const angle = Math.atan2(tan[1], tan[0]);
    return makeCar(driver, x, y, angle, track.length - back);
  });
  game.player = game.cars.find((c) => c.driver.id === 'player');
  game.finishedCount = 0;
}

/** Race progress used for positions: laps done * length + distance. */
export function raceProgress(car, trackLength) {
  return (car.lap - 1) * trackLength + Math.max(0, car.trackDistance);
}

export function positionOf(game, car) {
  // Finished cars rank by finish time (the results table's order); the
  // rest rank by live progress. Without this, a car that finished early
  // but stopped on the road would fall behind one still circulating.
  const finished = game.cars.filter((c) => c.finished).sort((a, b) => a.finishTime - b.finishTime);
  if (car.finished) return finished.indexOf(car) + 1;
  const racing = game.cars.filter((c) => !c.finished)
    .sort((a, b) => raceProgress(b, game.track.length) - raceProgress(a, game.track.length));
  return finished.length + racing.indexOf(car) + 1;
}

function showBanner(game, text, seconds = 2.4) {
  game.banner = text;
  game.bannerUntil = game.raceTime + seconds;
}

function startCountdown(game) {
  game.screen = SCREEN_COUNTDOWN;
  game.countdownLeft = RACE.countdownSeconds;
  game.countdownLights = 0;
  game.raceTime = 0;
  game.banner = null;
  for (const car of game.cars) {
    car.lap = 1;
    car.checkpoints = 0;
    car.finished = false;
    car.finishTime = null;
    car.lastLap = null;
    car.bestLap = null;
    car.lapStart = 0;
    car.speed = 0;
    car.vx = 0;
    car.vy = 0;
  }
  placeCarsOnGrid(game);
  game.audio.ensure();
  game.audio.count(false);
}

function beginRace(game) {
  game.screen = SCREEN_PLAY;
  game.raceTime = 0;
  game.audio.count(true);
  showBanner(game, 'GO!', 1.2);
}

function finishCar(game, car, time) {
  car.finished = true;
  car.finishTime = time;
  game.finishedCount += 1;
  if (car === game.player) {
    showBanner(game, 'FINISH!', 3);
    game.audio.fanfare();
    if (positionOf(game, car) === 1) showBanner(game, '🏆 YOU WIN THE SENJA COAST GP!', 3);
  }
}

/** A car crossed the start line: count the lap if it passed the checkpoints. */
function crossStartLine(game, car, prevMod) {
  const L = game.track.length;
  const newMod = car.trackDistance % L;
  if (!(prevMod > L * 0.9 && newMod < L * 0.1)) return;
  if (car.checkpoints < CHECKPOINTS.length) return;
  const lapTime = game.raceTime - car.lapStart;
  car.lastLap = lapTime;
  if (car.bestLap == null || lapTime < car.bestLap) car.bestLap = lapTime;
  car.lapStart = game.raceTime;
  car.checkpoints = 0;
  car.lap += 1;
  if (car === game.player) {
    if (car.lap > RACE.laps) finishCar(game, car, game.raceTime);
    else if (car.lap === RACE.laps) showBanner(game, 'FINAL LAP!', 2.4);
    else showBanner(game, `LAP ${car.lap}`, 1.6);
  } else if (car.lap > RACE.laps) {
    finishCar(game, car, game.raceTime);
  }
}

function stepRace(game, dt) {
  game.raceTime += dt;
  if (game.banner && game.raceTime > game.bannerUntil) game.banner = null;
  const race = { player: game.player };
  for (const car of game.cars) {
    if (car.finished) continue;
    const prevDistance = car.trackDistance;
    const prevMod = prevDistance % game.track.length;
    const prevFrac = prevMod / game.track.length;
    const ctrl = car === game.player && !game.attract
      ? game.input.driveControl()
      : driveAi(car, game.track, race);
    if (car === game.player && game.attract) {
      const auto = driveAutopilot(car, game.track);
      Object.assign(ctrl, auto);
    }
    const events = stepCar(car, ctrl, dt, game.track);
    if (car.drifting) {
      const bx = car.x - Math.cos(car.angle) * 14;
      const by = car.y - Math.sin(car.angle) * 14;
      game.particles.spawnSmoke(bx, by, car.angle);
      game.particles.addSkid(bx, by, car.angle);
    }
    if (car.boostTime > 0) {
      const bx = car.x - Math.cos(car.angle) * 20;
      const by = car.y - Math.sin(car.angle) * 20;
      game.particles.spawnSparks(bx, by, car.angle + Math.PI);
    }
    if (events.scraped) {
      game.particles.spawnSparks(car.x, car.y, car.angle);
      game.camera.trauma = Math.min(1, game.camera.trauma + 0.35);
      if (car === game.player) game.audio.scrape();
    }
    // Checkpoints: count one only when the car drives across it (a crossing,
    // not an absolute value — the grid sits at frac ~0.98, past all three).
    const frac = (car.trackDistance % game.track.length) / game.track.length;
    const nextCp = CHECKPOINTS[car.checkpoints];
    if (nextCp !== undefined && prevFrac < nextCp && frac >= nextCp) car.checkpoints += 1;
    crossStartLine(game, car, prevMod);
  }
  // Car-to-car contact.
  for (let i = 0; i < game.cars.length; i++) {
    for (let j = i + 1; j < game.cars.length; j++) {
      collideCars(game.cars[i], game.cars[j]);
    }
  }
  game.particles.step(dt);
  // The player is home: project the rivals' finish times from the road
  // still ahead of them, so the results screen does not wait a full lap.
  if (game.player.finished && game.finishedCount < game.cars.length) {
    for (const car of game.cars) {
      if (car.finished) continue;
      const lapsLeft = RACE.laps - (car.lap - 1);
      const remaining = lapsLeft * game.track.length - (car.trackDistance % game.track.length);
      const pace = Math.max(220, Math.hypot(car.vx, car.vy));
      car.finishTime = game.raceTime + remaining / pace;
      car.finished = true;
      game.finishedCount += 1;
    }
  }
  const p = game.player;
  const look = 60 + p.speed * 0.22;
  const tx = p.x + Math.cos(p.angle) * look;
  const ty = p.y + Math.sin(p.angle) * look;
  game.camera.x += (tx - game.camera.x) * Math.min(1, dt * 5);
  game.camera.y += (ty - game.camera.y) * Math.min(1, dt * 5);
  game.camera.zoom += ((1.02 - Math.min(0.22, p.speed / 3200)) - game.camera.zoom) * Math.min(1, dt * 2);
  game.camera.trauma = Math.max(0, game.camera.trauma - dt * 1.4);
  const shake = game.camera.trauma * game.camera.trauma * 9;
  const t = performance.now() / 1000;
  game.camera.shakeX = shake * Math.sin(t * 47.3);
  game.camera.shakeY = shake * Math.sin(t * 39.7);
  game.audio.engine(Math.min(1, p.speed / 640), game.screen === SCREEN_PLAY);
  if (game.player.finished && game.finishedCount === game.cars.length) {
    game.banner = null;
    game.screen = SCREEN_RESULTS;
  }
}

/** Let unfinished rivals roll home after the player finishes, for results. */
function stepResults(game, dt) {
  let allDone = true;
  for (const car of game.cars) {
    if (car.finished) continue;
    allDone = false;
    const prevMod = car.trackDistance % game.track.length;
    const prevFrac = prevMod / game.track.length;
    const events = stepCar(car, driveAi(car, game.track, { player: game.player }), dt, game.track);
    if (events.scraped) game.particles.spawnSparks(car.x, car.y, car.angle);
    const frac = (car.trackDistance % game.track.length) / game.track.length;
    const nextCp = CHECKPOINTS[car.checkpoints];
    if (nextCp !== undefined && prevFrac < nextCp && frac >= nextCp) car.checkpoints += 1;
    crossStartLine(game, car, prevMod);
  }
  game.particles.step(dt);
  if (allDone) game.finishedCount = game.cars.length;
}

function resize(game) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  game.canvas.width = Math.floor(window.innerWidth * dpr);
  game.canvas.height = Math.floor(window.innerHeight * dpr);
  game.view = { width: window.innerWidth, height: window.innerHeight, dpr };
}

function frame(game, now) {
  const dt = Math.min(0.05, (now - game.lastTick) / 1000 || 0.016);
  game.lastTick = now;
  const input = game.input;
  if (input.wasPressed(KEYS.mute)) game.audio.setMuted(!game.audio.muted);

  if (game.screen === SCREEN_TITLE) {
    if (input.wasPressed(KEYS.confirm)) {
      game.audio.ensure();
      startCountdown(game);
    }
    // Attract mode: the field circulates behind the title.
    stepRaceAttract(game, dt);
  } else if (game.screen === SCREEN_COUNTDOWN) {
    const before = game.countdownLeft;
    game.countdownLeft -= dt;
    const lights = Math.max(0, Math.min(3, Math.ceil(game.countdownLeft) === 0 ? 3 : RACE.countdownSeconds - Math.floor(game.countdownLeft)));
    game.countdownLights = game.countdownLeft > 0 ? 3 - Math.floor(game.countdownLeft) : 3;
    if (Math.ceil(before) !== Math.ceil(game.countdownLeft) && game.countdownLeft > 0) game.audio.count(false);
    if (game.countdownLeft <= 0) beginRace(game);
    stepCountdownCars(game, dt);
  } else if (game.screen === SCREEN_PLAY) {
    if (input.wasPressed(KEYS.pause)) {
      game.screen = SCREEN_PAUSE;
    } else if (input.wasPressed(KEYS.reset)) {
      resetPlayerToTrack(game);
    } else {
      stepRace(game, dt);
    }
  } else if (game.screen === SCREEN_PAUSE) {
    if (input.wasPressed(KEYS.pause)) game.screen = SCREEN_PLAY;
    if (input.wasPressed(KEYS.reset)) {
      placeCarsOnGrid(game);
      startCountdown(game);
    }
  } else if (game.screen === SCREEN_RESULTS) {
    stepResults(game, dt);
    if (input.wasPressed(KEYS.confirm)) startCountdown(game);
  }
  input.endFrame();
  drawFrame(game.ctx, game.view, game);
  requestAnimationFrame((t) => frame(game, t));
}

/** Title backdrop: AI cars circulate slowly so the track reads at once. */
function stepRaceAttract(game, dt) {
  game.attract = true;
  const race = { player: game.player };
  for (const car of game.cars) {
    const ctrl = driveAi(car, game.track, race);
    stepCar(car, ctrl, dt * 0.55, game.track);
    const frac = (car.trackDistance % game.track.length) / game.track.length;
    if (frac < 0.05 && car.trackDistance > game.track.length * 0.5) car.trackDistance %= game.track.length;
  }
  game.attract = false;
  const p = game.player;
  game.camera.x += (p.x - game.camera.x) * Math.min(1, dt * 2);
  game.camera.y += (p.y - game.camera.y) * Math.min(1, dt * 2);
  game.camera.zoom += (0.62 - game.camera.zoom) * Math.min(1, dt);
  game.particles.step(dt);
}

function stepCountdownCars(game, dt) {
  // Cars hold the grid; engines rev (speed stays 0, camera settles).
  const p = game.player;
  game.camera.x += (p.x - game.camera.x) * Math.min(1, dt * 4);
  game.camera.y += (p.y - game.camera.y) * Math.min(1, dt * 4);
  game.camera.zoom += (0.95 - game.camera.zoom) * Math.min(1, dt * 2);
  game.audio.engine(0.15 + (RACE.countdownSeconds - game.countdownLeft) * 0.1, true);
}

function resetPlayerToTrack(game) {
  const p = game.player;
  const near = pointAt(game.track, p.trackDistance);
  const tan = tangentAt(game.track, p.trackDistance);
  p.x = near[0];
  p.y = near[1];
  p.angle = Math.atan2(tan[1], tan[0]);
  p.vx = 0;
  p.vy = 0;
  p.speed = 0;
  showBanner(game, 'BACK ON TRACK', 1.2);
}

export function startGame() {
  const canvas = document.getElementById('game');
  const game = createGame(canvas);
  game.positionOf = (car) => positionOf(game, car);
  // Inspection handle for playtests (read-only from the outside).
  window.__game = game;
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  resize(game);
  window.addEventListener('resize', () => resize(game));
  if (shot) {
    game.shotMode = shot;
    const screen = stageShot(shot, game);
    game.screen = screen;
    drawFrame(game.ctx, game.view, game);
    document.title = `SENJA COAST GP — shot ${shot}`;
    return game;
  }
  game.lastTick = performance.now();
  requestAnimationFrame((t) => frame(game, t));
  return game;
}

if (typeof window !== 'undefined') {
  window.addEventListener('DOMContentLoaded', startGame);
}
