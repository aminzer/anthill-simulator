import type { Mouth } from './colony';
import type { Spider } from './spiders';
import { ANT_MAX_ENERGY } from './params';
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
  /** Walking through the nest to the food stores to eat. */
  Eating: 10,
  /** Walking through the nest to the food stores to pick up a meal for the queen or a larva. */
  Fetching: 11,
  /** Carrying a meal to the queen or a larva. */
  Feeding: 12,
  /** On the surface, attacking a spider. */
  Fighting: 13,
} as const;
export type AntState = (typeof AntState)[keyof typeof AntState];

export const ANT_STATE_COUNT = Object.keys(AntState).length;

/** What each state is called on screen, indexed by AntState. */
export const ANT_STATE_NAMES: readonly string[] = [
  'Отдыхает',
  'Выходит из гнезда',
  'Ищет еду',
  'Возвращается',
  'Несёт в кладовую',
  'Разгружается',
  'Идёт копать',
  'Копает',
  'Выносит грунт',
  'Высыпает грунт',
  'Идёт поесть',
  'Берёт еду для кормления',
  'Кормит',
  'Сражается',
];

export const Cargo = {
  None: 0,
  Food: 1,
  Soil: 2,
} as const;
export type Cargo = (typeof Cargo)[keyof typeof Cargo];

/** How an ant's life ended, if it has. */
export const Fate = {
  Alive: 0,
  OldAge: 1,
  Hunger: 2,
  Spider: 3,
} as const;
export type Fate = (typeof Fate)[keyof typeof Fate];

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
  /** Who the ant is bringing a meal to while feeding. */
  mouth: Mouth | null = null;
  /** The spider the ant is attacking while fighting. */
  foe: Spider | null = null;
  /** Ticks lived. */
  age = 0;
  /** The age at which it dies of old age. */
  lifespan = Infinity;
  /** Ticks of activity left before it starves; eating tops it up. */
  energy = ANT_MAX_ENERGY;
  /** Stays Alive until the ant is removed from the colony; then it says why. */
  fate: Fate = Fate.Alive;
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
