/* Everything the eye sees: the coast, the circuit, the four cars (each with
   its own silhouette), the HUD that stays off the road, and the title,
   countdown and results screens. Canvas 2D only, no images. */

import { TRACK_WIDTH, KERB_HALF } from './track.js';
import { kmh } from './car.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_RESULTS = 'results';
export const SCREEN_PAUSE = 'pause';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function fmtTime(seconds) {
  if (seconds == null) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
}

/** Paint the static world once to an offscreen canvas; the frame redraws it. */
export function prerenderWorld(track, decor, world) {
  const c = document.createElement('canvas');
  c.width = world.width;
  c.height = world.height;
  const ctx = c.getContext('2d');

  // Grass base, then the sea and the beach on the east edge.
  const grass = ctx.createLinearGradient(0, 0, world.width, world.height);
  grass.addColorStop(0, '#5da244');
  grass.addColorStop(0.5, '#4c8f3a');
  grass.addColorStop(1, '#5da244');
  ctx.fillStyle = grass;
  ctx.fillRect(0, 0, world.width, world.height);
  const sea = ctx.createLinearGradient(2780, 0, world.width, 0);
  sea.addColorStop(0, '#2fa8c9');
  sea.addColorStop(1, '#0e6f9e');
  ctx.fillStyle = sea;
  ctx.fillRect(2780, 0, world.width - 2780, world.height);
  ctx.fillStyle = '#e8d28a';
  ctx.fillRect(2720, 0, 60, world.height);
  // Sea shimmer.
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2;
  for (let y = 60; y < world.height; y += 130) {
    ctx.beginPath();
    ctx.moveTo(2840, y);
    ctx.quadraticCurveTo(2960, y + 14, 3120, y - 6);
    ctx.stroke();
  }
  for (const b of decor.boats) {
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.a);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff5a3c';
    ctx.fillRect(-4, -22, 3, 22);
    ctx.beginPath();
    ctx.moveTo(-4, -22);
    ctx.lineTo(14, -4);
    ctx.lineTo(-4, -4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Track: outer kerb ring, asphalt, centre dashes, edge lines.
  const pts = track.points;
  const drawRing = (halfWidth, style) => {
    ctx.beginPath();
    for (let i = 0; i <= pts.length; i++) {
      const p = pts[i % pts.length];
      const t = track.tangents[i % pts.length];
      const x = p[0] - t[1] * halfWidth;
      const y = p[1] + t[0] * halfWidth;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    for (let i = pts.length; i >= 0; i--) {
      const p = pts[i % pts.length];
      const t = track.tangents[i % pts.length];
      ctx.lineTo(p[0] + t[1] * halfWidth, p[1] - t[0] * halfWidth);
    }
    ctx.closePath();
    ctx.fillStyle = style;
    ctx.fill();
  };
  // Red/white kerbs only where the road bends hard.
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i <= pts.length; i++) {
    const p = pts[i % pts.length];
    const t = track.tangents[i % pts.length];
    const x = p[0] - t[1] * KERB_HALF;
    const y = p[1] + t[0] * KERB_HALF;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let i = pts.length; i >= 0; i--) {
    const p = pts[i % pts.length];
    const t = track.tangents[i % pts.length];
    ctx.lineTo(p[0] + t[1] * KERB_HALF, p[1] - t[0] * KERB_HALF);
  }
  ctx.closePath();
  ctx.clip();
  for (let i = 0; i < pts.length; i += 2) {
    if (track.curve[i] < 0.03) continue;
    const p = pts[i];
    const t = track.tangents[i];
    ctx.fillStyle = (Math.floor(i / 2) % 2 === 0) ? '#e23b2e' : '#f5f5f5';
    ctx.save();
    ctx.translate(p[0], p[1]);
    ctx.rotate(Math.atan2(t[1], t[0]));
    ctx.fillRect(-8, -KERB_HALF, 16, KERB_HALF * 2);
    ctx.restore();
  }
  ctx.restore();
  drawRing(TRACK_WIDTH / 2 + 2, '#3a3f46');
  drawRing(TRACK_WIDTH / 2, '#43484f');
  // Centre dashes.
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 34]);
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);

  // Start/finish: checkered line across the road at sample 0.
  const p0 = pts[0];
  const t0 = track.tangents[0];
  ctx.save();
  ctx.translate(p0[0], p0[1]);
  ctx.rotate(Math.atan2(t0[1], t0[0]));
  for (let r = 0; r < 2; r++) {
    for (let cI = 0; cI < 8; cI++) {
      ctx.fillStyle = (r + cI) % 2 === 0 ? '#111111' : '#ffffff';
      ctx.fillRect(-7 + r * 7, -TRACK_WIDTH / 2 + cI * (TRACK_WIDTH / 8), 7, TRACK_WIDTH / 8);
    }
  }
  ctx.restore();

  // Palms and grandstands.
  for (const palm of decor.palms) {
    ctx.save();
    ctx.translate(palm.x, palm.y);
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(palm.lean * 14, -16);
    ctx.stroke();
    ctx.fillStyle = '#2f7d32';
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + palm.lean;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * 10 + palm.lean * 14, -16 + Math.sin(a) * 6, 13, 5, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  for (const s of decor.stands) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.rot);
    ctx.fillStyle = '#dfe6ee';
    ctx.fillRect(-s.w / 2, -s.h / 2, s.w, s.h);
    ctx.fillStyle = '#ff7a1a';
    ctx.fillRect(-s.w / 2, -s.h / 2, s.w, 12);
    ctx.fillStyle = '#334155';
    for (let y = -s.h / 2 + 24; y < s.h / 2 - 8; y += 22) {
      ctx.fillRect(-s.w / 2 + 4, y, s.w - 8, 10);
    }
    ctx.restore();
  }
  return c;
}

/** One car, drawn from above. Silhouette differs per driver. */
export function drawCar(ctx, car) {
  const d = car.driver;
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  ctx.shadowColor = 'rgba(0,0,0,0.35)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetY = 3;
  // Wheels.
  ctx.fillStyle = '#141414';
  const wheel = (x, y) => ctx.fillRect(x - 6, y - 4, 12, 8);
  wheel(10, -11);
  wheel(10, 7);
  wheel(-11, -11);
  wheel(-11, 7);
  // Body by silhouette.
  ctx.fillStyle = d.color;
  ctx.beginPath();
  if (d.shape === 'arrow') {
    ctx.moveTo(21, 0);
    ctx.lineTo(12, -9);
    ctx.lineTo(-14, -10);
    ctx.lineTo(-18, -6);
    ctx.lineTo(-18, 6);
    ctx.lineTo(-14, 10);
    ctx.lineTo(12, 9);
  } else if (d.shape === 'wedge') {
    ctx.moveTo(20, -4);
    ctx.lineTo(20, 4);
    ctx.lineTo(-16, 10);
    ctx.lineTo(-18, -10);
  } else if (d.shape === 'dart') {
    ctx.moveTo(23, 0);
    ctx.lineTo(6, -7);
    ctx.lineTo(-18, -8);
    ctx.lineTo(-18, 8);
    ctx.lineTo(6, 7);
  } else {
    ctx.moveTo(18, -9);
    ctx.lineTo(18, 9);
    ctx.lineTo(-18, 9);
    ctx.lineTo(-18, -9);
  }
  ctx.closePath();
  ctx.fill();
  ctx.shadowColor = 'transparent';
  // Stripe and cockpit.
  ctx.fillStyle = d.stripe;
  ctx.fillRect(-12, -2, 22, 4);
  ctx.fillStyle = '#101820';
  ctx.beginPath();
  ctx.ellipse(1, 0, 7, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Spoiler for the arrow, roof number for everyone.
  if (d.shape === 'arrow') {
    ctx.fillStyle = d.dark;
    ctx.fillRect(-20, -11, 4, 22);
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(d.name[0], -8, 0);
  ctx.restore();
}

/** The whole frame: world, skid marks, particles, cars, then HUD. */
export function drawFrame(ctx, view, game) {
  const { width, height } = view;
  const dpr = view.dpr || 1;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = '#243b2a';
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  const cam = game.camera;
  ctx.translate(width / 2, height / 2);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x + cam.shakeX, -cam.y + cam.shakeY);
  ctx.drawImage(game.worldCanvas, 0, 0);
  game.particles.draw(ctx);
  const cars = [...game.cars].sort((a, b) => a.y - b.y);
  for (const car of cars) drawCar(ctx, car);
  ctx.restore();
  drawHud(ctx, view, game);
  if (game.screen === SCREEN_TITLE) drawTitle(ctx, view, game);
  if (game.screen === SCREEN_COUNTDOWN) drawCountdown(ctx, view, game);
  if (game.screen === SCREEN_RESULTS) drawResults(ctx, view, game);
  if (game.screen === SCREEN_PAUSE) drawPause(ctx, view);
  if (game.banner) drawBanner(ctx, view, game.banner);
}

/* ---- HUD: big readable numbers, kept to the edges, off the road. ---- */

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8,12,20,0.72)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawHud(ctx, view, game) {
  const player = game.player;
  const { width, height } = view;
  ctx.textBaseline = 'alphabetic';
  // Top-left: lap and position.
  panel(ctx, 14, 14, 218, 74);
  ctx.fillStyle = '#ffe14d';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`LAP ${Math.min(player.lap, game.race.laps)}/${game.race.laps}`, 28, 44);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(`POS ${game.positionOf(player)} / ${game.cars.length}`, 28, 72);
  // Top-right: race time and best lap.
  panel(ctx, width - 268, 14, 254, 74);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(`TIME ${fmtTime(game.raceTime)}`, width - 28, 44);
  ctx.fillStyle = '#9be15d';
  ctx.font = '16px sans-serif';
  ctx.fillText(`BEST ${fmtTime(player.bestLap)}`, width - 28, 70);
  // Bottom-left: speed, big.
  panel(ctx, 14, height - 92, 210, 78);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText(`${kmh(player)}`, 28, height - 40);
  ctx.font = 'bold 15px sans-serif';
  ctx.fillStyle = '#ffe14d';
  ctx.fillText('km/h', 118, height - 40);
  ctx.fillStyle = '#cbd5e1';
  ctx.font = '13px sans-serif';
  ctx.fillText(player.offTrack ? 'OFF TRACK — SLOW' : player.drifting ? 'DRIFT!' : 'TELUK SENJA CIRCUIT', 28, height - 22);
  // Drift-charge boost meter: fills while a drift is held, drains as the
  // burst fires. The risk/reward is visible before it is felt.
  const charge = player.boostTime > 0 ? player.boostTime / 0.9 : player.driftCharge;
  if (charge > 0.03) {
    const bx = 14;
    const by = height - 112;
    panel(ctx, bx, by, 210, 16);
    ctx.fillStyle = charge >= 1 ? '#7dff5e' : '#ffb020';
    roundRect(ctx, bx + 4, by + 4, 202 * Math.min(1, charge), 8, 4);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(player.boostTime > 0 ? 'BOOST!' : 'DRIFT BOOST — release for speed', bx + 4, by - 4);
  }
  drawMinimap(ctx, view, game);
  // Bottom-centre hint during the first seconds.
  if (game.screen === SCREEN_PLAY && game.raceTime < 6) {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '15px sans-serif';
    ctx.fillText('↑ accelerate · ↓ brake · ← → steer · hold SPACE to drift-charge a boost · R reset · P pause', width / 2, height - 16);
  }
}

function drawMinimap(ctx, view, game) {
  const { width, height } = view;
  const mw = 190;
  const mh = 132;
  const x0 = width - mw - 14;
  const y0 = height - mh - 14;
  panel(ctx, x0, y0, mw, mh);
  const sx = (mw - 24) / game.world.width;
  const sy = (mh - 24) / game.world.height;
  const s = Math.min(sx, sy);
  const ox = x0 + 12;
  const oy = y0 + 12;
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 5;
  ctx.beginPath();
  game.track.points.forEach((p, i) => {
    const x = ox + p[0] * s;
    const y = oy + p[1] * s;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of game.cars) {
    ctx.fillStyle = car.driver.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * s, oy + car.y * s, car === game.player ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0b0f16';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function drawBanner(ctx, view, text) {
  ctx.textAlign = 'center';
  ctx.font = 'bold 34px sans-serif';
  const w = ctx.measureText(text).width + 56;
  panel(ctx, view.width / 2 - w / 2, 108, w, 58);
  ctx.fillStyle = '#ffe14d';
  ctx.fillText(text, view.width / 2, 148);
}

function drawTitle(ctx, view, game) {
  ctx.fillStyle = 'rgba(6,10,18,0.55)';
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe14d';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText('SENJA COAST GP', view.width / 2, 150);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('Sunset Grand Prix · Teluk Senja Circuit · 3 laps · 4 cars', view.width / 2, 190);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#dbe7f3';
  ctx.fillText('Beat BAYU, SARI and RIMBA around the coast. Brake early for the hairpin,', view.width / 2, 236);
  ctx.fillText('drift the S-curves, and own the long seaside straight.', view.width / 2, 260);
  // Driver cards.
  const cardW = 210;
  const gap = 18;
  const total = game.cars.length * cardW + (game.cars.length - 1) * gap;
  let x = view.width / 2 - total / 2;
  game.cars.forEach((car) => {
    panel(ctx, x, 300, cardW, 118);
    ctx.fillStyle = car.driver.color;
    ctx.beginPath();
    ctx.arc(x + 34, 340, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0b0f16';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(car.driver.name[0], x + 34, 346);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(car.driver.name, x + 60, 338);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '13px sans-serif';
    ctx.fillText(car.driver.blurb, x + 60, 360, cardW - 72);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe14d';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(car === game.player ? '★ YOU — starts 4th' : `Top ${car.driver.topSpeed} km/h`, x + cardW / 2, 398);
    x += cardW + gap;
  });
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText('Press ENTER to race', view.width / 2, 486);
  ctx.font = '15px sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('↑ / W accelerate · ↓ / S brake · ← → / A D steer · hold SPACE to drift-charge a boost · R reset to track · M sound', view.width / 2, 518);
  ctx.fillText('A complete race: 3 laps, live positions, best lap, and a finish that counts.', view.width / 2, 544);
}

function drawCountdown(ctx, view, game) {
  const lights = game.countdownLights;
  const cx = view.width / 2;
  ctx.textAlign = 'center';
  // Start lights gantry.
  panel(ctx, cx - 150, 96, 300, 84);
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(cx - 80 + i * 80, 138, 26, 0, Math.PI * 2);
    ctx.fillStyle = i < lights ? '#ff2e2e' : '#3a1515';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px sans-serif';
  const label = game.countdownLeft > 0 ? String(Math.ceil(game.countdownLeft)) : 'GO!';
  ctx.fillStyle = game.countdownLeft > 0 ? '#ffffff' : '#7dff5e';
  ctx.fillText(label, cx, 260);
  ctx.fillStyle = '#dbe7f3';
  ctx.font = '17px sans-serif';
  ctx.fillText('Hold ↑ to launch — a good start wins the first corner', cx, 296);
}

function drawResults(ctx, view, game) {
  ctx.fillStyle = 'rgba(6,10,18,0.62)';
  ctx.fillRect(0, 0, view.width, view.height);
  const cx = view.width / 2;
  ctx.textAlign = 'center';
  const rows = [...game.cars].sort((a, b) => (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity));
  const playerWon = game.player.finished && rows[0] === game.player;
  ctx.fillStyle = '#ffe14d';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText(playerWon ? '🏆 YOU WIN!' : 'RACE FINISH', cx, 130);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px sans-serif';
  ctx.fillText(`Your time ${fmtTime(game.player.finishTime)}  ·  Best lap ${fmtTime(game.player.bestLap)}`, cx, 168);
  const w = 560;
  const y0 = 210;
  panel(ctx, cx - w / 2, y0, w, rows.length * 52 + 26);
  rows.forEach((car, i) => {
    const y = y0 + 44 + i * 52;
    ctx.textAlign = 'left';
    ctx.fillStyle = car.driver.color;
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(`${i + 1}`, cx - w / 2 + 24, y);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(car.driver.name, cx - w / 2 + 64, y);
    if (car === game.player) {
      ctx.fillStyle = '#ffe14d';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('YOU', cx - w / 2 + 64, y + 20);
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = '#dbe7f3';
    ctx.font = '19px sans-serif';
    ctx.fillText(fmtTime(car.finishTime), cx + w / 2 - 24, y);
    if (i > 0 && rows[0].finishTime != null && car.finishTime != null) {
      ctx.font = '14px sans-serif';
      ctx.fillStyle = '#9fb3c8';
      ctx.fillText(`+${(car.finishTime - rows[0].finishTime).toFixed(3)}s`, cx + w / 2 - 24, y + 20);
    }
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('Press ENTER to race again', cx, y0 + rows.length * 52 + 78);
  ctx.font = '15px sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('Teluk Senja Circuit — 3 laps, 4 cars, one sunset.', cx, y0 + rows.length * 52 + 106);
}

function drawPause(ctx, view) {
  ctx.fillStyle = 'rgba(6,10,18,0.6)';
  ctx.fillRect(0, 0, view.width, view.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px sans-serif';
  ctx.fillText('PAUSED', view.width / 2, view.height / 2 - 10);
  ctx.font = '17px sans-serif';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText('Press P to resume · R to restart the race', view.width / 2, view.height / 2 + 28);
}
