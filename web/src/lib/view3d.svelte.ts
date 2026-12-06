import { can3d } from '#lib/pet3d.ts';

const KEY = 'pet-view-3d';
const browser = typeof window !== 'undefined';

/**
 * Whether the home screen shows the companion in 3D (an opt-in preference kept on this device).
 * It also falls back to the flat sprite by itself: reduced motion, no WebGL, or a failed load.
 */
class View3d {
  /** The player asked for it. */
  on = $state(browser ? localStorage.getItem(KEY) === '1' : false);
  /** Loading or drawing failed: stay on the sprite until the next visit. */
  failed = $state(false);
  /** The device can do it (WebGL, no reduced-motion preference). */
  available = browser ? can3d(window) : false;

  /** Show the 3D companion now. */
  get active(): boolean {
    return this.on && this.available && !this.failed;
  }

  toggle() {
    this.on = !this.on;
    this.failed = false;
    localStorage.setItem(KEY, this.on ? '1' : '0');
  }
}

export const view3d = new View3d();
