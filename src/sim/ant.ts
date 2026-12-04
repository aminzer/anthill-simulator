import type { Layer } from './world';

export const AntState = {
  /** Idling in a chamber until its timer runs out. */
  Resting: 0,
  /** Walking through the nest to an entrance. */
  Leaving: 1,
  /** On the surface, looking for food. */
  Searching: 2,
  /** On the surface, heading back to the nest (with or without food). */
  Returning: 3,
  /** Walking through the nest to a chamber. */
  Storing: 4,
  /** In a chamber, putting its load down. */
  Unloading: 5,
} as const;
export type AntState = (typeof AntState)[keyof typeof AntState];

export const ANT_STATE_NAMES: readonly string[] = [
  'Resting',
  'Leaving the nest',
  'Searching',
  'Returning',
  'Carrying to store',
  'Unloading',
];

export class Ant {
  readonly id: number;
  /** Position in cells; the integer part is the cell the ant stands on. */
  x: number;
  y: number;
  /** Position one tick ago, so drawing can glide between ticks. */
  prevX: number;
  prevY: number;
  heading: number;
  layer: Layer;
  state: AntState;
  carrying = false;
  /** Ticks walked since leaving the nest (searching) or the food (returning). Sets trail strength. */
  trailAge = 0;
  /** Countdown while resting or unloading; count-up of the journey while returning. */
  timer = 0;
  /** Small sideways offset so ants in a narrow tunnel do not all walk the same line. */
  readonly lane: number;

  constructor(id: number, x: number, y: number, heading: number, layer: Layer, state: AntState, lane: number) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.prevX = x;
    this.prevY = y;
    this.heading = heading;
    this.layer = layer;
    this.state = state;
    this.lane = lane;
  }

  /** Moves the ant instantly (e.g. through an entrance) without a glide from the old spot. */
  place(x: number, y: number, layer: Layer): void {
    this.x = x;
    this.y = y;
    this.prevX = x;
    this.prevY = y;
    this.layer = layer;
  }
}

export class Colony {
  readonly ants: Ant[] = [];
  /** Units of food brought into the nest. */
  foodStored = 0;
}
