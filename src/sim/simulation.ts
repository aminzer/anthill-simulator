import { TICKS_PER_DAY, WORLD_HEIGHT, WORLD_WIDTH } from '../config';
import { Ant, AntState, Colony } from './ant';
import { updateAnt } from './behavior';
import { distanceField, UNREACHABLE } from './flowfield';
import { FoodMap, placePile } from './food';
import {
  EVAPORATE_EVERY,
  FOOD_PER_CELL,
  FOOD_TRAIL_HALF_LIFE,
  HOME_TRAIL_HALF_LIFE,
  INITIAL_ANTS,
  INITIAL_PILES,
  PILE_MIN_DISTANCE,
  PILE_SPAWN_BELOW,
  PILE_SPAWN_EVERY,
} from './params';
import { evaporationFactor, PheromoneField } from './pheromones';
import { Rng } from './rng';
import { Cell, Layer, type World } from './world';
import { generateWorld } from './worldgen';

/** Tick 0 is 06:00 on day 1. */
const START_OFFSET = TICKS_PER_DAY / 4;
const HOME_EVAPORATION = evaporationFactor(EVAPORATE_EVERY, HOME_TRAIL_HALF_LIFE);
const FOOD_EVAPORATION = evaporationFactor(EVAPORATE_EVERY, FOOD_TRAIL_HALF_LIFE);

/** Walking-distance maps the ants navigate by. Rebuilt whenever the terrain changes. */
export interface Fields {
  /** Surface: steps to the nearest nest entrance. */
  surfaceHome: Uint16Array;
  /** Underground: steps to the nearest entrance. */
  toEntrance: Uint16Array;
  /** Underground: steps to the nearest chamber. */
  toChamber: Uint16Array;
}

export interface SimulationOptions {
  width?: number;
  height?: number;
  ants?: number;
  piles?: number;
}

/**
 * The whole simulated state. It knows nothing about rendering or real time:
 * call step() once per tick and read the state back.
 */
export class Simulation {
  readonly seed: number;
  readonly world: World;
  /** Source of all randomness during the run, so runs are reproducible. */
  readonly rng: Rng;
  readonly colony = new Colony();
  /** Food lying on the surface. */
  readonly food: FoodMap;
  /** Surface scent laid by outbound ants; it rises towards the nest. */
  readonly toHome: PheromoneField;
  /** Surface scent laid by ants carrying food; it rises towards the food. */
  readonly toFood: PheromoneField;
  fields: Fields;
  tick = 0;
  private readonly fieldRevision: [number, number];

  constructor(seed: number, options: SimulationOptions = {}) {
    const { width = WORLD_WIDTH, height = WORLD_HEIGHT, ants = INITIAL_ANTS, piles = INITIAL_PILES } = options;
    this.seed = seed >>> 0;
    this.world = generateWorld({ width, height, seed: this.seed });
    this.rng = new Rng(this.seed ^ 0x5bd1e995);
    this.food = new FoodMap(width, height);
    this.toHome = new PheromoneField(width, height);
    this.toFood = new PheromoneField(width, height);
    this.fields = this.buildFields();
    this.fieldRevision = [this.world.revision[0], this.world.revision[1]];

    this.populate(ants);
    // The first pile is close by, so the colony finds something early on.
    if (piles > 0) this.spawnPile(PILE_MIN_DISTANCE, PILE_MIN_DISTANCE + 20);
    for (let i = 1; i < piles; i++) this.spawnPile(PILE_MIN_DISTANCE);
  }

  /** Advances the simulation by one tick. */
  step(): void {
    this.tick++;

    const revision = this.world.revision;
    if (revision[0] !== this.fieldRevision[0] || revision[1] !== this.fieldRevision[1]) {
      this.fields = this.buildFields();
      this.fieldRevision[0] = revision[0];
      this.fieldRevision[1] = revision[1];
    }

    const ants = this.colony.ants;
    for (let i = 0; i < ants.length; i++) updateAnt(ants[i], this);

    if (this.tick % EVAPORATE_EVERY === 0) {
      this.toHome.evaporate(HOME_EVAPORATION);
      this.toFood.evaporate(FOOD_EVAPORATION);
    }

    if (this.tick % PILE_SPAWN_EVERY === 0 && this.food.total < PILE_SPAWN_BELOW) {
      this.spawnPile(PILE_MIN_DISTANCE);
    }
  }

  /** Drops food at a surface cell (used when the user feeds the colony). Returns units placed. */
  dropFood(x: number, y: number, radius = 2): number {
    return placePile(this.world, this.food, x, y, radius, FOOD_PER_CELL);
  }

  /** Day number, starting at 1. */
  get day(): number {
    return 1 + Math.floor((this.tick + START_OFFSET) / TICKS_PER_DAY);
  }

  /** Fraction of the current day elapsed, 0 at midnight and 0.5 at noon. */
  get timeOfDay(): number {
    return ((this.tick + START_OFFSET) % TICKS_PER_DAY) / TICKS_PER_DAY;
  }

  /** Time of day as HH:MM. */
  get clock(): string {
    const minutes = Math.floor(this.timeOfDay * 24 * 60);
    const hh = String(Math.floor(minutes / 60)).padStart(2, '0');
    const mm = String(minutes % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  private buildFields(): Fields {
    const world = this.world;
    const entrances = world.entrances.map((e) => world.index(e.x, e.y));
    const chambers: number[] = [];
    const underground = world.cells[Layer.Underground];
    for (let i = 0; i < underground.length; i++) {
      if (underground[i] === Cell.Chamber) chambers.push(i);
    }
    return {
      surfaceHome: distanceField(world, Layer.Surface, entrances),
      toEntrance: distanceField(world, Layer.Underground, entrances),
      toChamber: distanceField(world, Layer.Underground, chambers),
    };
  }

  /** Starts the colony in its chambers; the ants set out a few at a time. */
  private populate(count: number): void {
    const world = this.world;
    const chambers: number[] = [];
    const underground = world.cells[Layer.Underground];
    for (let i = 0; i < underground.length; i++) {
      if (underground[i] === Cell.Chamber) chambers.push(i);
    }
    if (chambers.length === 0) return;

    for (let id = 0; id < count; id++) {
      const cell = chambers[this.rng.int(chambers.length)];
      const ant = new Ant(
        id,
        (cell % world.width) + 0.5,
        Math.floor(cell / world.width) + 0.5,
        this.rng.range(0, Math.PI * 2),
        Layer.Underground,
        AntState.Resting,
        this.rng.range(-0.3, 0.3),
      );
      ant.timer = 1 + id * 3 + this.rng.int(30);
      this.colony.ants.push(ant);
    }
  }

  /** Puts a pile somewhere ants can walk to, at least minDistance steps from the nest. */
  private spawnPile(minDistance: number, maxDistance = UNREACHABLE - 1): boolean {
    const { width, height } = this.world;
    const home = this.fields.surfaceHome;
    const margin = 5;
    for (let attempt = 0; attempt < 200; attempt++) {
      const x = margin + this.rng.int(width - margin * 2);
      const y = margin + this.rng.int(height - margin * 2);
      const steps = home[this.world.index(x, y)];
      if (steps === UNREACHABLE || steps < minDistance || steps > maxDistance) continue;
      const radius = 2 + this.rng.int(2);
      placePile(this.world, this.food, x, y, radius, FOOD_PER_CELL);
      return true;
    }
    return false;
  }
}
