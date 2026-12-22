import { Spring, prefersReducedMotion } from 'svelte/motion';

// The front page's box and the round bar are one rubber shape: when the last of the introduction goes behind the bar the
// box snaps into the bar, and coming back the bar stretches out into the box. While it moves, the bar draws the whole
// shape (`tail`: how far it reaches below the bar) and the introduction is only the text on it.

/** What is still seen of the introduction, in px, when the bar lets go of it. */
export const LET_GO = 24;
/** A jump of the page (Home, End) moves the edge by no more than this. */
const LONGEST = 48;
const OPEN = 120;
const BOX_RADIUS = 24;
const BAR_RADIUS = 32;

export class BoxMorph {
  // how far the edge is from where it will rest
  #offset = new Spring(0, { stiffness: 0.1, damping: 0.2, precision: 0.2 });
  #attached: boolean | null = null;
  #rest: () => number;

  /** `rest`: how far the box reaches below the bar now, when nothing moves. */
  constructor(rest: () => number) { this.#rest = rest; }

  /** Call it on every change; `null` until the introduction is measured, so nothing moves while the page loads. */
  set(attached: boolean | null) {
    const before = this.#attached;
    this.#attached = attached;
    if (before === null || attached === null || before === attached || prefersReducedMotion.current) return;
    const from = attached ? this.#offset.current - this.#rest() : this.#offset.current + LET_GO;
    void this.#offset.set(Math.max(-LONGEST, Math.min(LONGEST, from)), { instant: true });
    this.#offset.target = 0;
  }

  /** With the box well open (a quick scroll) its own edge takes over: it follows the page without any delay. */
  get moving() { return this.#offset.current !== 0 && this.#rest() < OPEN; }
  get tail() { return this.#rest() + this.#offset.current; }
  /** The opacity of the text: it comes in as the edge gets near its place. */
  get text() { return Math.max(0, Math.min(1, 1 + (this.#offset.current + 10) / 14)); }
  get radius() { return BAR_RADIUS - (BAR_RADIUS - BOX_RADIUS) * Math.max(0, Math.min(1, this.tail / LET_GO)); }
  /** Squeezed flat, it gets a little wider. */
  get bulge() { return Math.max(0, -this.tail) * 0.6; }
}
