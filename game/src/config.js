/* Race setup for SENJA COAST GP: laps, drivers, speeds and the world size.
   One job: every number the rest of the game tunes against lives here. */

export const WORLD = { width: 3200, height: 2200 };

export const RACE = {
  laps: 3,
  cars: 4,
  countdownSeconds: 3,
  // Physics are in pixels per second; DISPLAY_SCALE turns them into km/h.
  displayScale: 0.42,
  offTrackGrip: 0.45,
  sandGrip: 0.3,
};

export const CAR_TUNING = {
  accel: 430,
  brake: 700,
  reverseAccel: 220,
  maxSpeed: 640,
  maxReverse: 160,
  drag: 0.35,
  grip: 3.4,
  driftGrip: 1.5,
  turnRate: 2.9,
  radius: 15,
};

/* The four drivers. Silhouette, colour and skill all differ so the field
   reads at a glance and the cars play differently. */
export const DRIVERS = [
  {
    id: 'player', name: 'KENCANA', color: '#ff7a1a', dark: '#b34d00',
    stripe: '#ffe14d', shape: 'arrow', topSpeed: 640, corner: 0.98, nerve: 1.0,
    blurb: 'YOU — the sunset arrow',
  },
  {
    id: 'bayu', name: 'BAYU', color: '#19c2b8', dark: '#0a6e68',
    stripe: '#e8fffb', shape: 'wedge', topSpeed: 628, corner: 1.02, nerve: 0.92,
    blurb: 'The calm wedge — brakes late',
  },
  {
    id: 'sari', name: 'SARI', color: '#ff3d7f', dark: '#a3124a',
    stripe: '#ffffff', shape: 'dart', topSpeed: 652, corner: 0.94, nerve: 1.05,
    blurb: 'The pink dart — fastest on straights',
  },
  {
    id: 'rimba', name: 'RIMBA', color: '#8dff2e', dark: '#4d8a00',
    stripe: '#12330a', shape: 'box', topSpeed: 612, corner: 1.06, nerve: 0.88,
    blurb: 'The green box — tidy through corners',
  },
];

export const KEYS = {
  up: ['ArrowUp', 'KeyW'],
  down: ['ArrowDown', 'KeyS'],
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  drift: ['Space'],
  reset: ['KeyR'],
  pause: ['KeyP', 'Escape'],
  confirm: ['Enter'],
  mute: ['KeyM'],
};
