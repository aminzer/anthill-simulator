import { Ant, type AntState, type Cargo } from './ant';
import { Brood, type BroodStage, type ColonyStats, type Mouth, Queen } from './colony';
import type { HistoryData } from './history';
import type { NestData } from './nest';
import { packFloats, packRuns, type PackedFloats, unpackFloats, unpackRuns } from './pack';
import { Simulation, type SimulationSettings } from './simulation';
import { Spider } from './spiders';
import { Layer, type Point } from './world';

export const SAVE_FORMAT = 'anthill-save';
export const SAVE_VERSION = 1;

/** Largest map side a save may ask for. */
const MAX_SIDE = 2048;
/** `mouth` of an ant that is feeding the queen. */
const MOUTH_QUEEN = -2;
const NOBODY = -1;

/**
 * One ant, as a row of numbers: id, x, y, heading, layer, state, cargo, trailAge, timer,
 * chamber, digCell, targetX, targetY, mouth, foe, age, lifespan, energy, lane.
 * `mouth` is an index into the brood, MOUTH_QUEEN or NOBODY; `foe` is an index into the
 * spiders or NOBODY; `lifespan` is null for an ant that does not age.
 */
type AntRow = (number | null)[];
const ANT_FIELDS = 19;

/** x, y, stage, age, growth, fed, hungryFor, reserved (0 or 1). */
type BroodRow = number[];
const BROOD_FIELDS = 8;

/** id, x, y, heading, health, eaten, age, cooldown, leaving. */
type SpiderRow = number[];
const SPIDER_FIELDS = 9;

/** A whole simulation as plain data that survives JSON. */
export interface SaveData {
  format: typeof SAVE_FORMAT;
  version: number;
  seed: number;
  width: number;
  height: number;
  settings: SimulationSettings;
  tick: number;
  rng: number;
  world: { surface: number[]; underground: number[]; entrances: Point[] };
  nest: NestData;
  food: number[];
  stores: number[];
  toHome: PackedFloats;
  toFood: PackedFloats;
  env: { light: number; raining: boolean; rain: number; showers: number; changeAt: number | null };
  colony: {
    nextId: number;
    stats: ColonyStats;
    queen: { x: number; y: number; heading: number; energy: number; alive: boolean; reserved: boolean; eggsLaid: number } | null;
    brood: BroodRow[];
    ants: AntRow[];
  };
  spiders: SpiderRow[];
  history: HistoryData;
}

/** Thrown when something handed to loadSimulation is not a save this version can read. */
export class SaveError extends Error {}

/** Captures everything needed to carry a run on later, exactly as it would have gone. */
export function saveSimulation(sim: Simulation): SaveData {
  const { world, colony, env } = sim;
  const { queen, brood } = colony;

  const mouthOf = (mouth: Mouth | null): number => {
    if (!mouth) return NOBODY;
    if (mouth === queen) return MOUTH_QUEEN;
    // A larva that has since died or pupated is no longer in the list, and so counts as nobody.
    return brood.indexOf(mouth as Brood);
  };

  return {
    format: SAVE_FORMAT,
    version: SAVE_VERSION,
    seed: sim.seed,
    width: world.width,
    height: world.height,
    settings: sim.settings,
    tick: sim.tick,
    rng: sim.rng.state,
    world: {
      surface: packRuns(world.cells[Layer.Surface]),
      underground: packRuns(world.cells[Layer.Underground]),
      entrances: world.entrances.map((e) => ({ x: e.x, y: e.y })),
    },
    nest: sim.nest.snapshot(),
    food: packRuns(sim.food.amounts),
    stores: packRuns(sim.stores.amounts),
    toHome: packFloats(sim.toHome.values),
    toFood: packFloats(sim.toFood.values),
    env: {
      light: env.light,
      raining: env.raining,
      rain: env.rain,
      showers: env.showers,
      changeAt: Number.isFinite(env.changeAt) ? env.changeAt : null,
    },
    colony: {
      nextId: colony.nextId,
      stats: { ...colony.stats },
      queen: queen && {
        x: queen.x,
        y: queen.y,
        heading: queen.heading,
        energy: queen.energy,
        alive: queen.alive,
        reserved: queen.reserved,
        eggsLaid: queen.eggsLaid,
      },
      brood: brood.map((b) => [b.x, b.y, b.stage, b.age, b.growth, b.fed, b.hungryFor, b.reserved ? 1 : 0]),
      ants: colony.ants.map((a) => [
        a.id,
        a.x,
        a.y,
        a.heading,
        a.layer,
        a.state,
        a.cargo,
        a.trailAge,
        a.timer,
        a.chamber,
        a.digCell,
        a.targetX,
        a.targetY,
        mouthOf(a.mouth),
        a.foe ? sim.spiders.indexOf(a.foe) : NOBODY,
        a.age,
        Number.isFinite(a.lifespan) ? a.lifespan : null,
        a.energy,
        a.lane,
      ]),
    },
    spiders: sim.spiders.map((s) => [s.id, s.x, s.y, s.heading, s.health, s.eaten, s.age, s.cooldown, s.leaving]),
    history: sim.history.snapshot(),
  };
}

/**
 * Rebuilds a simulation from saved data. The result carries on exactly as the saved
 * one would have. Throws SaveError if the data is not a save, or not one this version reads.
 */
export function loadSimulation(input: unknown): Simulation {
  if (!isRecord(input) || input.format !== SAVE_FORMAT) throw new SaveError('not an anthill save');
  if (input.version !== SAVE_VERSION) throw new SaveError(`unsupported save version ${String(input.version)}`);
  const data = input as unknown as SaveData;
  try {
    return rebuild(data);
  } catch (error) {
    if (error instanceof SaveError) throw error;
    throw new SaveError(`damaged save: ${error instanceof Error ? error.message : String(error)}`);
  }
}

function rebuild(data: SaveData): Simulation {
  const { width, height } = data;
  if (!isSide(width) || !isSide(height)) throw new SaveError('bad map size');
  const size = width * height;

  // Start from an empty run of the same world, then put every piece of the saved state in place.
  const sim = new Simulation(data.seed, { ...data.settings, width, height, ants: 0, piles: 0, stores: 0 });
  const { world, colony, env } = sim;

  world.load(Layer.Surface, unpackRuns(data.world.surface, new Uint8Array(size)));
  world.load(Layer.Underground, unpackRuns(data.world.underground, new Uint8Array(size)));
  world.entrances.length = 0;
  for (const e of data.world.entrances) world.entrances.push({ x: e.x, y: e.y });

  sim.nest.restore(data.nest);
  sim.food.load(unpackRuns(data.food, new Uint8Array(size)));
  sim.stores.load(unpackRuns(data.stores, new Uint8Array(size)));
  unpackFloats(data.toHome, sim.toHome.values);
  unpackFloats(data.toFood, sim.toFood.values);

  env.light = data.env.light;
  env.raining = data.env.raining;
  env.rain = data.env.rain;
  env.showers = data.env.showers;
  env.changeAt = data.env.changeAt ?? Infinity;

  sim.spiders.length = 0;
  for (const row of data.spiders) {
    if (row.length !== SPIDER_FIELDS) throw new SaveError('bad spider');
    const [id, x, y, heading, health, eaten, age, cooldown, leaving] = row;
    const spider = new Spider(id, x, y, heading);
    spider.health = health;
    spider.eaten = eaten;
    spider.age = age;
    spider.cooldown = cooldown;
    spider.leaving = leaving;
    sim.spiders.push(spider);
  }

  const q = data.colony.queen;
  let queen: Queen | null = null;
  if (q) {
    queen = new Queen(q.x, q.y);
    queen.heading = q.heading;
    queen.energy = q.energy;
    queen.alive = q.alive;
    queen.reserved = q.reserved;
    queen.eggsLaid = q.eggsLaid;
  }
  colony.queen = queen;

  colony.brood.length = 0;
  for (const row of data.colony.brood) {
    if (row.length !== BROOD_FIELDS) throw new SaveError('bad brood');
    const [x, y, stage, age, growth, fed, hungryFor, reserved] = row;
    const item = new Brood(x, y);
    item.stage = stage as BroodStage;
    item.age = age;
    item.growth = growth;
    item.fed = fed;
    item.hungryFor = hungryFor;
    item.reserved = reserved === 1;
    colony.brood.push(item);
  }

  colony.ants.length = 0;
  for (const row of data.colony.ants) {
    if (row.length !== ANT_FIELDS) throw new SaveError('bad ant');
    const lifespan = row[16];
    const [id, x, y, heading, layer, state, cargo, trailAge, timer, chamber, digCell, targetX, targetY, mouth, foe, age] =
      row as number[];
    const ant = new Ant(id, x, y, heading, layer as Layer, state as AntState, row[18] as number);
    ant.cargo = cargo as Cargo;
    ant.trailAge = trailAge;
    ant.timer = timer;
    ant.chamber = chamber;
    ant.digCell = digCell;
    ant.targetX = targetX;
    ant.targetY = targetY;
    ant.mouth = mouth === MOUTH_QUEEN ? queen : mouth >= 0 ? (colony.brood[mouth] ?? null) : null;
    ant.foe = foe >= 0 ? (sim.spiders[foe] ?? null) : null;
    ant.age = age;
    ant.lifespan = lifespan ?? Infinity;
    ant.energy = row[17] as number;
    colony.ants.push(ant);
  }

  colony.nextId = data.colony.nextId;
  Object.assign(colony.stats, data.colony.stats);
  colony.countStates();

  sim.history.restore(data.history);
  sim.tick = data.tick;
  sim.rng.state = data.rng;
  sim.resync();
  return sim;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isSide(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 && value <= MAX_SIDE;
}
