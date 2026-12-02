/* Teluk Senja Circuit: the track itself. A closed Catmull-Rom loop through
   control points, sampled into a dense centreline. Everything else — cars,
   laps, the minimap, the camera — reads the centreline through here. */

import { mulberry32, range } from './random.js';

export const TRACK_WIDTH = 116;
export const KERB_HALF = TRACK_WIDTH / 2 + 10;

/* Control points in driving order. The shape is the memory hook: a long
   seaside straight on the east, a fast northern sweeper, an S through the
   palms on the west, and a tight hairpin at the south end. */
export const CONTROL_POINTS = [
  [2620, 1420], [2630, 1080], [2600, 760], [2440, 480], [2080, 340],
  [1660, 310], [1240, 380], [960, 540], [760, 800], [820, 1060],
  [640, 1320], [620, 1640], [820, 1860], [1180, 1930], [1560, 1860],
  [1960, 1760], [2320, 1820], [2580, 1700],
];

const SAMPLES_PER_SEGMENT = 48;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Build the sampled centreline: points, tangents, cumulative length. */
export function buildTrack() {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const raw = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k++) {
      raw.push(catmullRom(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT));
    }
  }
  // Resample to even spacing so "distance along track" is honest.
  const cum = [0];
  for (let i = 1; i <= raw.length; i++) {
    const a = raw[i - 1];
    const b = raw[i % raw.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = cum[raw.length];
  const step = 14;
  const count = Math.floor(total / step);
  const points = [];
  let seg = 0;
  for (let i = 0; i < count; i++) {
    const d = i * step;
    while (seg < raw.length - 1 && cum[seg + 1] < d) seg++;
    const a = raw[seg];
    const b = raw[(seg + 1) % raw.length];
    const span = cum[seg + 1] - cum[seg] || 1;
    const f = (d - cum[seg]) / span;
    points.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  }
  const length = count * step;
  const tangents = points.map((_, i) => {
    const a = points[(i - 1 + count) % count];
    const b = points[(i + 1) % count];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const m = Math.hypot(dx, dy) || 1;
    return [dx / m, dy / m];
  });
  // Curvature per sample, smoothed: how sharply the road bends here.
  const curve = points.map((_, i) => {
    const a = tangents[(i - 4 + count) % count];
    const b = tangents[(i + 4) % count];
    return Math.abs(a[0] * b[1] - a[1] * b[0]);
  });
  return { points, tangents, curve, length, count, step };
}

/** Index of the centreline sample nearest (x, y); `hint` narrows the search. */
export function nearestSample(track, x, y, hint = 0) {
  const { points, count } = track;
  let best = hint;
  let bestD = Infinity;
  const span = 90;
  const tryIndex = (i) => {
    const p = points[((i % count) + count) % count];
    const d = (p[0] - x) * (p[0] - x) + (p[1] - y) * (p[1] - y);
    if (d < bestD) { bestD = d; best = ((i % count) + count) % count; }
  };
  for (let o = -span; o <= span; o++) tryIndex(hint + o);
  if (bestD > 120 * 120) {
    for (let i = 0; i < count; i++) tryIndex(i);
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

/** Signed lateral offset from the centreline at sample `index`. */
export function lateralOffset(track, index, x, y) {
  const p = track.points[index];
  const t = track.tangents[index];
  return (x - p[0]) * -t[1] + (y - p[1]) * t[0];
}

export function pointAt(track, distance) {
  const d = ((distance % track.length) + track.length) % track.length;
  return track.points[Math.floor(d / track.step) % track.count];
}

export function tangentAt(track, distance) {
  const d = ((distance % track.length) + track.length) % track.length;
  return track.tangents[Math.floor(d / track.step) % track.count];
}

/** Sharpest bend within `ahead` pixels of `distance` — the AI brakes for it. */
export function maxCurveAhead(track, distance, ahead) {
  const start = Math.floor((((distance % track.length) + track.length) % track.length) / track.step);
  const steps = Math.ceil(ahead / track.step);
  let m = 0;
  for (let k = 0; k < steps; k++) {
    const c = track.curve[(start + k) % track.count];
    if (c > m) m = c;
  }
  return m;
}

/** What surface is under (x, y): asphalt, grass, sand by the sea, or sea. */
export function surfaceAt(track, x, y, hint = 0) {
  if (x > 2960) return 'sea';
  const { dist } = nearestSample(track, x, y, hint);
  if (dist <= TRACK_WIDTH / 2) return 'asphalt';
  if (x > 2740 && y < 1500) return 'sand';
  if (dist <= TRACK_WIDTH / 2 + 26) return 'grass';
  if (x > 2740) return 'sand';
  return 'grass';
}

/** Fixed decor: palms, grandstands and boats, seeded so every run matches. */
export function buildDecor(track, seed = 20261202) {
  const rng = mulberry32(seed);
  const palms = [];
  const stands = [];
  let guard = 0;
  while (palms.length < 90 && guard++ < 3000) {
    const x = range(rng, 120, 3080);
    const y = range(rng, 120, 2080);
    const { dist } = nearestSample(track, x, y, 0);
    if (dist > TRACK_WIDTH / 2 + 70 && x < 2720) {
      palms.push({ x, y, r: range(rng, 9, 15), lean: range(rng, -0.4, 0.4) });
    }
  }
  // Grandstands face the start straight and the hairpin.
  stands.push({ x: 2470, y: 1180, w: 26, h: 260, rot: 0 });
  stands.push({ x: 700, y: 1500, w: 26, h: 200, rot: 0.5 });
  const boats = [];
  for (let i = 0; i < 6; i++) {
    boats.push({ x: range(rng, 2990, 3140), y: range(rng, 200, 2000), a: range(rng, 0, Math.PI * 2) });
  }
  return { palms, stands, boats };
}
