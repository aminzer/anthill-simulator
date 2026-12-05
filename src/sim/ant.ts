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
  /** Walking through the nest to a spot where there is digging to do. */
  ToDig: 6,
  /** Excavating a cell of soil. */
  Digging: 7,
  /** Carrying excavated soil through the nest to an entrance. */
  Hauling: 8,
  /** On the surface, carrying soil to the edge of the mound. */
  Dumping: 9,
} as const;
export type AntState = (typeof AntState)[keyof typeof AntState];

export const ANT_STATE_COUNT = Object.keys(AntState).length;

export const ANT_STATE_NAMES: readonly string[] = [
  'Resting',
  'Leaving the nest',
  'Searching',
  'Returning',
  'Carrying to store',
  'Unloading',
  'Going to dig',
  'Digging',
  'Hauling soil',
  'Dumping soil',
];

export const Cargo = {
  None: 0,
  Food: 1,
  Soil: 2,
} as const;
export type Cargo = (typeof Cargo)[keyof typeof Cargo];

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
  cargo: Cargo = Cargo.None;
  /** Ticks walked since leaving the nest (searching) or the food (returning). Sets trail strength. */
  trailAge = 0;
  /** Countdown while resting, unloading or digging; count-up of the journey while returning. */
  timer = 0;
  /** The chamber the ant is heading for while storing, or -1. */
  chamber = -1;
  /** The cell the ant has claimed to dig, or -1. */
  digCell = -1;
  /** Where the ant is taking its soil while dumping. */
  targetX = 0;
  targetY = 0;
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
  /** How many ants are in each state, indexed by AntState. Refreshed every tick. */
  readonly census: number[] = new Array<number>(ANT_STATE_COUNT).fill(0);

  /** Ants currently on excavation duty, from walking to the site to dumping the soil. */
  get diggers(): number {
    const c = this.census;
    return c[AntState.ToDig] + c[AntState.Digging] + c[AntState.Hauling] + c[AntState.Dumping];
  }

  countStates(): void {
    this.census.fill(0);
    for (const ant of this.ants) this.census[ant.state]++;
  }
}
