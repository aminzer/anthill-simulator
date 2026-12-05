import { ANT_STATE_COUNT, AntState, type Ant } from './ant';
import { ENERGY_PER_FOOD, MEAL_TICKS, QUEEN_HUNGRY_BELOW, QUEEN_MAX_ENERGY } from './params';

/** Something in the nest that workers bring food to: the queen or a larva. */
export interface Mouth {
  readonly x: number;
  readonly y: number;
  readonly alive: boolean;
  /** Wants a meal right now. */
  readonly hungry: boolean;
  /** A worker is already on its way with food. */
  reserved: boolean;
  /** Takes one unit of food. */
  feed(): void;
}

export class Queen implements Mouth {
  x: number;
  y: number;
  heading = Math.PI / 2;
  energy = QUEEN_MAX_ENERGY * 0.75;
  alive = true;
  reserved = false;
  eggsLaid = 0;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
  }

  get hungry(): boolean {
    return this.alive && this.energy < QUEEN_HUNGRY_BELOW;
  }

  feed(): void {
    this.energy = Math.min(QUEEN_MAX_ENERGY, this.energy + ENERGY_PER_FOOD);
  }
}

export const BroodStage = {
  Egg: 0,
  Larva: 1,
  Pupa: 2,
} as const;
export type BroodStage = (typeof BroodStage)[keyof typeof BroodStage];

/** One egg, larva or pupa lying in the nursery. */
export class Brood implements Mouth {
  readonly x: number;
  readonly y: number;
  stage: BroodStage = BroodStage.Egg;
  /** Ticks spent as an egg or pupa. */
  age = 0;
  /** Larva: ticks of growth so far. */
  growth = 0;
  /** Larva: ticks of growth the food in its belly still pays for. */
  fed = 0;
  /** Larva: ticks since it ran out of food. */
  hungryFor = 0;
  alive = true;
  reserved = false;

  constructor(x: number, y: number) {
    this.x = x;
    this.y = y;
  }

  get hungry(): boolean {
    return this.alive && this.stage === BroodStage.Larva && this.fed <= 0;
  }

  feed(): void {
    this.fed += MEAL_TICKS;
    this.hungryFor = 0;
  }
}

export interface ColonyStats {
  eggsLaid: number;
  born: number;
  diedOfAge: number;
  starved: number;
  broodLost: number;
  /** Ants caught by spiders. */
  killed: number;
  /** Spiders the ants have brought down. */
  spidersKilled: number;
  /** Units of food carried into the nest so far. */
  foodDelivered: number;
}

export class Colony {
  readonly ants: Ant[] = [];
  /** Null only in a world with no chamber to put her in. */
  queen: Queen | null = null;
  readonly brood: Brood[] = [];
  readonly stats: ColonyStats = {
    eggsLaid: 0,
    born: 0,
    diedOfAge: 0,
    starved: 0,
    broodLost: 0,
    killed: 0,
    spidersKilled: 0,
    foodDelivered: 0,
  };
  /** How many ants are in each state, indexed by AntState. Refreshed every tick. */
  readonly census: number[] = new Array<number>(ANT_STATE_COUNT).fill(0);
  /** Mouths that want food and have no worker coming. Refreshed every tick. */
  hungryMouths = 0;
  /** The id the next ant or spider will get. */
  nextId = 0;

  /** Ants currently on excavation duty, from walking to the site to dumping the soil. */
  get diggers(): number {
    const c = this.census;
    return c[AntState.ToDig] + c[AntState.Digging] + c[AntState.Hauling] + c[AntState.Dumping];
  }

  /** Ants currently fetching food for, or carrying it to, the queen and larvae. */
  get nurses(): number {
    return this.census[AntState.Fetching] + this.census[AntState.Feeding];
  }

  newId(): number {
    return this.nextId++;
  }

  countStates(): void {
    this.census.fill(0);
    for (const ant of this.ants) this.census[ant.state]++;
  }

  /** How many brood are at the given stage. */
  countBrood(stage: BroodStage): number {
    let n = 0;
    for (const item of this.brood) if (item.stage === stage) n++;
    return n;
  }

  /**
   * Reserves a hungry mouth for the caller to feed, the queen first.
   * Returns null if nobody is waiting.
   */
  claimHungryMouth(): Mouth | null {
    const queen = this.queen;
    if (queen && queen.hungry && !queen.reserved) {
      queen.reserved = true;
      return queen;
    }
    // The larva that has waited longest is served first.
    let pick: Brood | null = null;
    for (const item of this.brood) {
      if (!item.hungry || item.reserved) continue;
      if (!pick || item.hungryFor > pick.hungryFor) pick = item;
    }
    if (pick) pick.reserved = true;
    return pick;
  }
}
