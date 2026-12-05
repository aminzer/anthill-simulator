import { TICKS_PER_DAY, WORLD_HEIGHT, WORLD_WIDTH } from '../config';
import { Ant, AntState, Colony } from './ant';
import { updateAnt } from './behavior';
import { distanceField, UNREACHABLE } from './flowfield';
import { FoodMap, placePile } from './food';
import { Nest } from './nest';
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
  PLAN_AHEAD,
  PLAN_EVERY,
  wantedNestArea,
} from './params';
import { evaporationFactor, PheromoneField } from './pheromones';
import { Rng } from './rng';
import { Layer, type World } from './world';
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
  /** The building plan and excavation state of the nest. */
  readonly nest: Nest;
  /** Food lying on the surface. */
  readonly food: FoodMap;
  /** Food put down in the nest's chambers. */
  readonly stores: FoodMap;
  /** Surface scent laid by outbound ants; it rises towards the nest. */
  readonly toHome: PheromoneField;
  /** Surface scent laid by ants carrying food; it rises towards the food. */
  readonly toFood: PheromoneField;
  readonly fields: Fields;
  tick = 0;
  private readonly seenTopology: [number, number];
  private seenNestRevision: number;

  constructor(seed: number, options: SimulationOptions = {}) {
    const { width = WORLD_WIDTH, height = WORLD_HEIGHT, ants = INITIAL_ANTS, piles = INITIAL_PILES } = options;
    this.seed = seed >>> 0;
    this.world = generateWorld({ width, height, seed: this.seed });
    this.rng = new Rng(this.seed ^ 0x5bd1e995);
    this.nest = new Nest(this.world);
    this.food = new FoodMap(width, height);
    this.stores = new FoodMap(width, height);
    this.toHome = new PheromoneField(width, height);
    this.toFood = new PheromoneField(width, height);

    const entrances = this.entranceCells();
    this.fields = {
      surfaceHome: distanceField(this.world, Layer.Surface, entrances),
      toEntrance: distanceField(this.world, Layer.Underground, entrances),
    };
    this.seenTopology = [this.world.topology[0], this.world.topology[1]];
    this.seenNestRevision = this.nest.revision;

    this.populate(ants);
    // The first pile is close by, so the colony finds something early on.
    if (piles > 0) this.spawnPile(PILE_MIN_DISTANCE, PILE_MIN_DISTANCE + 20);
    for (let i = 1; i < piles; i++) this.spawnPile(PILE_MIN_DISTANCE);
  }

  /** Advances the simulation by one tick. */
  step(): void {
    this.tick++;
    this.refreshFields();

    const colony = this.colony;
    colony.countStates();
    const ants = colony.ants;
    for (let i = 0; i < ants.length; i++) updateAnt(ants[i], this);

    if (this.tick % EVAPORATE_EVERY === 0) {
      this.toHome.evaporate(HOME_EVAPORATION);
      this.toFood.evaporate(FOOD_EVAPORATION);
    }

    if (this.tick % PILE_SPAWN_EVERY === 0 && this.food.total < PILE_SPAWN_BELOW) {
      this.spawnPile(PILE_MIN_DISTANCE);
    }

    if (this.tick % PLAN_EVERY === 0) this.planNest();
  }

  /** Drops food at a surface cell (used when the user feeds the colony). Returns units placed. */
  dropFood(x: number, y: number, radius = 2): number {
    return placePile(this.world, this.food, x, y, radius, FOOD_PER_CELL);
  }

  /** Open cells underground: tunnels and chambers. */
  get nestArea(): number {
    return this.nest.open.length;
  }

  /** Open cells the colony is aiming for; see wantedNestArea. */
  get wantedNestArea(): number {
    return wantedNestArea(this.colony.ants.length, this.colony.foodStored);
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

  /** Plans more nest while the colony wants more room than is dug or already planned. */
  private planNest(): void {
    if (this.colony.ants.length === 0) return;
    const nest = this.nest;
    if (nest.pending >= PLAN_AHEAD) return;
    if (this.nestArea + nest.pending >= this.wantedNestArea) return;
    nest.plan(this.rng);
  }

  /** Brings the navigation maps up to date with any terrain or plan changes since the last tick. */
  private refreshFields(): void {
    const world = this.world;
    const topology = world.topology;

    if (topology[Layer.Surface] !== this.seenTopology[Layer.Surface]) {
      this.seenTopology[Layer.Surface] = topology[Layer.Surface];
      distanceField(world, Layer.Surface, this.entranceCells(), this.fields.surfaceHome);
    }

    if (topology[Layer.Underground] !== this.seenTopology[Layer.Underground]) {
      this.seenTopology[Layer.Underground] = topology[Layer.Underground];
      distanceField(world, Layer.Underground, this.entranceCells(), this.fields.toEntrance);
      this.nest.rebuildChamberFields();
    }

    if (this.nest.revision !== this.seenNestRevision) {
      this.seenNestRevision = this.nest.revision;
      this.nest.rebuildDigField();
    }
  }

  private entranceCells(): number[] {
    return this.world.entrances.map((e) => this.world.index(e.x, e.y));
  }

  /** Starts the colony in its founding chamber; the ants set out a few at a time. */
  private populate(count: number): void {
    const world = this.world;
    const home = this.nest.chambers[0];
    if (!home) return;

    for (let id = 0; id < count; id++) {
      const cell = home.cells[this.rng.int(home.cells.length)];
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
