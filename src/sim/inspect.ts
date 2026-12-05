import { AntState, Fate, type Ant } from './ant';
import { BLOCKED, FOOD_IN_SIGHT, sense } from './behavior';
import type { Brood, Queen } from './colony';
import { downhill, UNREACHABLE } from './flowfield';
import { LOST_AFTER, NEST_SMELL_RADIUS, SENSE_ANGLE, SENSE_DISTANCE } from './params';
import type { Simulation } from './simulation';
import type { Spider } from './spiders';
import { Layer } from './world';

/** Something on the map the user can point at and ask about. */
export type Selection =
  | { kind: 'ant'; ant: Ant }
  | { kind: 'queen'; queen: Queen }
  | { kind: 'brood'; brood: Brood }
  | { kind: 'spider'; spider: Spider };

/** What one of an ant's three scent sensors is reading. */
export interface SensorReading {
  x: number;
  y: number;
  /** Scent strength there; 0 if there is none. */
  scent: number;
  /** The sensor is over ground the ant cannot walk on. */
  blocked: boolean;
  /** Food itself is within reach of the sensor. */
  food: boolean;
}

/** How an ant is deciding where to put its feet right now. */
export type Movement =
  /** Standing still or milling about in a chamber. */
  | { kind: 'idle' }
  /** Steering by scent: readings from the left, middle and right sensors, and the one it turns to. */
  | { kind: 'sensors'; scent: 'food' | 'home'; readings: [SensorReading, SensorReading, SensorReading]; chosen: number }
  /** Walking the shortest way to somewhere: the cells still ahead of it, nearest first. */
  | { kind: 'route'; cells: number[] }
  /** Heading straight for a point. */
  | { kind: 'target'; x: number; y: number };

const ROUTE_LIMIT = 600;
const IDLE: Movement = { kind: 'idle' };

/** The creature nearest to a point on a layer, within reach of it. Spiders and the queen win over workers. */
export function pick(sim: Simulation, layer: Layer, x: number, y: number, reach: number): Selection | null {
  const { colony } = sim;

  if (layer === Layer.Surface) {
    for (const spider of sim.spiders) {
      if (Math.hypot(spider.x - x, spider.y - y) <= Math.max(reach, 1.8)) return { kind: 'spider', spider };
    }
  } else {
    const queen = colony.queen;
    if (queen && Math.hypot(queen.x - x, queen.y - y) <= Math.max(reach, 1.2)) return { kind: 'queen', queen };
  }

  let nearest: Ant | null = null;
  let nearestSquared = reach * reach;
  for (const ant of colony.ants) {
    if (ant.layer !== layer) continue;
    const dx = ant.x - x;
    const dy = ant.y - y;
    const squared = dx * dx + dy * dy;
    if (squared <= nearestSquared) {
      nearestSquared = squared;
      nearest = ant;
    }
  }
  if (nearest) return { kind: 'ant', ant: nearest };

  if (layer === Layer.Underground) {
    let lying: Brood | null = null;
    let lyingSquared = reach * reach;
    for (const item of colony.brood) {
      const dx = item.x - x;
      const dy = item.y - y;
      const squared = dx * dx + dy * dy;
      if (squared <= lyingSquared) {
        lyingSquared = squared;
        lying = item;
      }
    }
    if (lying) return { kind: 'brood', brood: lying };
  }
  return null;
}

/** True while the selected creature is still in the world. */
export function stillThere(selection: Selection): boolean {
  switch (selection.kind) {
    case 'ant':
      return selection.ant.fate === Fate.Alive;
    case 'queen':
      return true; // A dead queen stays where she lay.
    case 'brood':
      return selection.brood.alive;
    case 'spider':
      return selection.spider.alive;
  }
}

/** Works out how the ant is choosing its next step, mirroring what its behaviour does. */
export function describeMovement(ant: Ant, sim: Simulation): Movement {
  const { fields, nest } = sim;
  switch (ant.state) {
    case AntState.Leaving:
    case AntState.Hauling:
      return route(ant, sim, fields.toEntrance);
    case AntState.Storing: {
      const chamber = nest.chambers[ant.chamber];
      return chamber ? route(ant, sim, chamber.field) : IDLE;
    }
    case AntState.ToDig:
      return route(ant, sim, nest.digField);
    case AntState.Eating:
    case AntState.Fetching:
      return route(ant, sim, fields.toStores);
    case AntState.Feeding: {
      const nursery = nest.nursery;
      const mouth = ant.mouth;
      if (!nursery || !mouth) return IDLE;
      const here = sim.world.index(Math.floor(ant.x), Math.floor(ant.y));
      if (nest.chamberOf[here] !== nursery.id) return route(ant, sim, nursery.field);
      return { kind: 'target', x: mouth.x, y: mouth.y };
    }
    case AntState.Digging: {
      if (ant.digCell < 0) return IDLE;
      const width = sim.world.width;
      return { kind: 'target', x: (ant.digCell % width) + 0.5, y: Math.floor(ant.digCell / width) + 0.5 };
    }
    case AntState.Dumping:
      return { kind: 'target', x: ant.targetX, y: ant.targetY };
    case AntState.Fighting:
      return ant.foe ? { kind: 'target', x: ant.foe.x, y: ant.foe.y } : IDLE;
    case AntState.Searching:
      return sensors(ant, sim, 'food');
    case AntState.Returning: {
      // Close to the nest, or once the trails have led it around too long, it walks straight home.
      const home = fields.surfaceHome;
      const steps = home[sim.world.index(Math.floor(ant.x), Math.floor(ant.y))];
      if (steps <= NEST_SMELL_RADIUS || ant.timer > LOST_AFTER) return route(ant, sim, home);
      const reading = sensors(ant, sim, 'home');
      // With no home scent in reach it falls back on its sense of direction.
      const anyScent = reading.kind === 'sensors' && reading.readings.some((r) => r.scent > 0);
      return anyScent ? reading : route(ant, sim, home);
    }
    default:
      return IDLE;
  }
}

function sensors(ant: Ant, sim: Simulation, scent: 'food' | 'home'): Movement {
  const field = scent === 'food' ? sim.toFood : sim.toHome;
  const seekFood = scent === 'food';
  const read = (offset: number): SensorReading & { value: number } => {
    const angle = ant.heading + offset;
    const value = sense(ant, sim, field, offset, seekFood);
    const food = value >= FOOD_IN_SIGHT;
    return {
      x: ant.x + Math.cos(angle) * SENSE_DISTANCE,
      y: ant.y + Math.sin(angle) * SENSE_DISTANCE,
      scent: value === BLOCKED ? 0 : food ? value - FOOD_IN_SIGHT : value,
      blocked: value === BLOCKED,
      food,
      value,
    };
  };
  const left = read(-SENSE_ANGLE);
  const ahead = read(0);
  const right = read(SENSE_ANGLE);

  // The same rule the ant steers by: keep straight unless a side reads stronger.
  let chosen = 1;
  if (ahead.value < left.value || ahead.value < right.value) chosen = left.value > right.value ? 0 : 2;
  return { kind: 'sensors', scent, readings: [left, ahead, right], chosen };
}

/** The cells from where the ant stands down a distance field to what the field leads to. */
function route(ant: Ant, sim: Simulation, field: Uint16Array): Movement {
  const world = sim.world;
  let cell = world.index(Math.floor(ant.x), Math.floor(ant.y));
  if (field[cell] === UNREACHABLE) return IDLE;
  const cells: number[] = [];
  for (let guard = 0; guard < ROUTE_LIMIT && field[cell] !== 0; guard++) {
    const next = downhill(world, field, cell % world.width, Math.floor(cell / world.width));
    if (next < 0) break;
    cells.push(next);
    cell = next;
  }
  return { kind: 'route', cells };
}
