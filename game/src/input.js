/* Keyboard input: one job — which keys are down right now, and which
   single-press actions fired since the last frame. */

import { KEYS } from './config.js';

export function makeInput() {
  return {
    down: new Set(),
    pressed: new Set(),
    attach() {
      window.addEventListener('keydown', (e) => {
        if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
          e.preventDefault();
        }
        if (!e.repeat) this.pressed.add(e.code);
        this.down.add(e.code);
      });
      window.addEventListener('keyup', (e) => this.down.delete(e.code));
      window.addEventListener('blur', () => this.down.clear());
    },
    has(group) {
      return group.some((code) => this.down.has(code));
    },
    wasPressed(group) {
      return group.some((code) => this.pressed.has(code));
    },
    endFrame() {
      this.pressed.clear();
    },
    /** Driving control from the keys: throttle, brake, steer, drift. */
    driveControl() {
      return {
        throttle: this.has(KEYS.up) ? 1 : 0,
        brake: this.has(KEYS.down) ? 1 : 0,
        steer: (this.has(KEYS.left) ? -1 : 0) + (this.has(KEYS.right) ? 1 : 0),
        drift: this.has(KEYS.drift),
      };
    },
  };
}
