import { AntState, Cargo, type Ant } from './ant';
import { downhill, UNREACHABLE } from './flowfield';
import {
  ANT_SPEED,
  DIG_TICKS,
  FOOD_TRAIL_FADE,
  GIVE_UP_AFTER,
  HOME_TRAIL_FADE,
  LOST_AFTER,
  MAX_DIGGER_SHARE,
  MOUND_GROWTH,
  MOUND_MAX_RADIUS,
  NEST_SMELL_RADIUS,
  SENSE_ANGLE,
  SENSE_DISTANCE,
  SIGNAL_FLOOR,
  TURN_RATE,
  WANDER,
} from './params';
import type { PheromoneField } from './pheromones';
import type { Simulation } from './simulation';
import { Cell, CELL_INFO, Layer } from './world';

/** A sensor reading for ground the ant cannot walk on. */
const BLOCKED = -1;
/** Added to a sensor reading when food itself is in reach, so it always beats a trail. */
const FOOD_IN_SIGHT = 100;

/** Advances one ant by one tick. */
export function updateAnt(ant: Ant, sim: Simulation): void {
  ant.prevX = ant.x;
  ant.prevY = ant.y;
  switch (ant.state) {
    case AntState.Resting:
      rest(ant, sim);
      break;
    case AntState.Leaving:
      if (follow(ant, sim, sim.fields.toEntrance)) emerge(ant, sim);
      break;
    case AntState.Searching:
      search(ant, sim);
      break;
    case AntState.Returning:
      goHome(ant, sim);
      break;
    case AntState.Storing:
      store(ant, sim);
      break;
    case AntState.Unloading:
      unload(ant, sim);
      break;
    case AntState.ToDig:
      goDig(ant, sim);
      break;
    case AntState.Digging:
      dig(ant, sim);
      break;
    case AntState.Hauling:
      if (follow(ant, sim, sim.fields.toEntrance)) emergeWithSoil(ant, sim);
      break;
    case AntState.Dumping:
      dump(ant, sim);
      break;
  }
}

// --- Choosing work ---------------------------------------------------------

/** True if there is digging to do and not enough ants already on it. */
function wantsDigger(sim: Simulation): boolean {
  const { nest, colony } = sim;
  if (nest.sites === 0) return false;
  const limit = Math.min(Math.ceil(colony.ants.length * MAX_DIGGER_SHARE), nest.sites * 2 + 1);
  return colony.diggers < limit;
}

function startDigging(ant: Ant, sim: Simulation): void {
  ant.state = AntState.ToDig;
  // Counted straight away so ants deciding later this tick see the job as taken.
  sim.colony.census[AntState.ToDig]++;
}

// --- In the nest -----------------------------------------------------------

function rest(ant: Ant, sim: Simulation): void {
  if (--ant.timer <= 0) {
    if (wantsDigger(sim)) startDigging(ant, sim);
    else ant.state = AntState.Leaving;
    return;
  }
  if (sim.rng.chance(0.3)) shuffle(ant, sim, ANT_SPEED * 0.5, true);
}

function store(ant: Ant, sim: Simulation): void {
  const chamber = sim.nest.chambers[ant.chamber];
  if (chamber && !follow(ant, sim, chamber.field)) return;
  ant.state = AntState.Unloading;
  ant.timer = 20 + sim.rng.int(50);
}

function unload(ant: Ant, sim: Simulation): void {
  shuffle(ant, sim, ANT_SPEED * 0.6, true);
  if (--ant.timer > 0) return;
  if (ant.cargo === Cargo.Food) {
    sim.colony.foodStored++;
    sim.stores.add(Math.floor(ant.x), Math.floor(ant.y), 1);
  }
  ant.cargo = Cargo.None;
  ant.state = AntState.Resting;
  ant.timer = 30 + sim.rng.int(120);
}

/** Comes out of the entrance the ant is standing on and starts a foraging trip. */
function emerge(ant: Ant, sim: Simulation): void {
  ant.place(Math.floor(ant.x) + 0.5, Math.floor(ant.y) + 0.5, Layer.Surface);
  ant.heading = sim.rng.range(0, Math.PI * 2);
  ant.state = AntState.Searching;
  ant.trailAge = 0;
}

/** Goes down the entrance the ant is standing on and decides what to do inside. */
function enterNest(ant: Ant, sim: Simulation): void {
  ant.place(Math.floor(ant.x) + 0.5, Math.floor(ant.y) + 0.5, Layer.Underground);
  if (ant.cargo === Cargo.None && wantsDigger(sim)) {
    startDigging(ant, sim);
    return;
  }
  ant.chamber = sim.nest.randomChamber(sim.rng);
  ant.state = AntState.Storing;
}

// --- Digging ---------------------------------------------------------------

function goDig(ant: Ant, sim: Simulation): void {
  const field = sim.nest.digField;
  const cx = Math.floor(ant.x);
  const cy = Math.floor(ant.y);
  if (field[sim.world.index(cx, cy)] === UNREACHABLE) {
    // The work has been taken or finished; go foraging instead.
    ant.state = AntState.Leaving;
    return;
  }
  if (!follow(ant, sim, field)) return;

  const cell = sim.nest.claimNear(cx, cy);
  if (cell < 0) return; // Another ant claimed it this tick; the field catches up next tick.
  ant.digCell = cell;
  ant.state = AntState.Digging;
  ant.timer = DIG_TICKS;
  const width = sim.world.width;
  ant.heading = Math.atan2(Math.floor(cell / width) + 0.5 - ant.y, (cell % width) + 0.5 - ant.x);
}

function dig(ant: Ant, sim: Simulation): void {
  if (--ant.timer > 0) return;
  sim.nest.finishDig(ant.digCell);
  ant.digCell = -1;
  ant.cargo = Cargo.Soil;
  ant.state = AntState.Hauling;
}

/** Comes out with a load of soil and picks a spot on the rim of the mound to drop it. */
function emergeWithSoil(ant: Ant, sim: Simulation): void {
  const ex = Math.floor(ant.x);
  const ey = Math.floor(ant.y);
  ant.place(ex + 0.5, ey + 0.5, Layer.Surface);
  ant.state = AntState.Dumping;
  ant.targetX = ant.x;
  ant.targetY = ant.y;

  // Walk outwards in a random direction to the first cell that is not yet mound.
  for (let attempt = 0; attempt < 6; attempt++) {
    const angle = sim.rng.range(0, Math.PI * 2);
    for (let r = 1; r <= MOUND_MAX_RADIUS; r += 0.5) {
      const x = Math.floor(ex + 0.5 + Math.cos(angle) * r);
      const y = Math.floor(ey + 0.5 + Math.sin(angle) * r);
      const cell = sim.world.get(Layer.Surface, x, y);
      if (!CELL_INFO[cell].walkable) break;
      if (cell === Cell.Mound || cell === Cell.Entrance) continue;
      ant.targetX = x + 0.5;
      ant.targetY = y + 0.5;
      return;
    }
  }
}

function dump(ant: Ant, sim: Simulation): void {
  const dx = ant.targetX - ant.x;
  const dy = ant.targetY - ant.y;
  const distance = Math.hypot(dx, dy);

  if (distance > ANT_SPEED) {
    ant.heading = Math.atan2(dy, dx);
    if (tryStep(ant, sim, ant.heading)) return;
    // Something is in the way: this spot will do.
  }

  const cx = Math.floor(ant.x);
  const cy = Math.floor(ant.y);
  const ground = sim.world.get(Layer.Surface, cx, cy);
  const canBuild = ground === Cell.Grass || ground === Cell.Dirt || ground === Cell.Sand;
  if (canBuild && sim.rng.chance(MOUND_GROWTH)) sim.world.set(Layer.Surface, cx, cy, Cell.Mound);

  ant.cargo = Cargo.None;
  ant.state = AntState.Returning;
  // It only just stepped out, so it needs no trail to find the entrance again.
  ant.timer = LOST_AFTER + 1;
}

// --- Foraging --------------------------------------------------------------

function search(ant: Ant, sim: Simulation): void {
  const cx = Math.floor(ant.x);
  const cy = Math.floor(ant.y);
  ant.trailAge++;

  if (sim.food.takeNear(cx, cy)) {
    ant.cargo = Cargo.Food;
    ant.state = AntState.Returning;
    ant.trailAge = 0;
    ant.timer = 0;
    ant.heading += Math.PI;
    sim.toFood.deposit(cx, cy, 1);
    return;
  }

  if (ant.trailAge > GIVE_UP_AFTER) {
    ant.state = AntState.Returning;
    ant.timer = 0;
    return;
  }

  sim.toHome.deposit(cx, cy, Math.exp(-ant.trailAge * HOME_TRAIL_FADE));
  steer(ant, sim, sim.toFood, true);
  advance(ant, sim);
}

function goHome(ant: Ant, sim: Simulation): void {
  const cx = Math.floor(ant.x);
  const cy = Math.floor(ant.y);
  ant.timer++;

  if (ant.cargo === Cargo.Food) {
    ant.trailAge++;
    sim.toFood.deposit(cx, cy, Math.exp(-ant.trailAge * FOOD_TRAIL_FADE));
  }

  // Close to the nest, or after trails have led it around for too long, the ant walks
  // straight home. Otherwise it climbs the home trail, falling back on its sense of
  // direction wherever there is no trail to read.
  const home = sim.fields.surfaceHome;
  const stepsFromNest = home[sim.world.index(cx, cy)];
  const direct = stepsFromNest <= NEST_SMELL_RADIUS || ant.timer > LOST_AFTER;
  if (direct || !steer(ant, sim, sim.toHome, false)) {
    if (follow(ant, sim, home)) enterNest(ant, sim);
  } else {
    advance(ant, sim);
  }
}

/**
 * Turns the ant towards the strongest of three readings taken ahead-left, ahead and
 * ahead-right. Returns true if there was any scent (or food) to go by; with nothing
 * to follow the ant just meanders.
 */
function steer(ant: Ant, sim: Simulation, field: PheromoneField, seekFood: boolean): boolean {
  const ahead = sense(ant, sim, field, 0, seekFood);
  const left = sense(ant, sim, field, -SENSE_ANGLE, seekFood);
  const right = sense(ant, sim, field, SENSE_ANGLE, seekFood);
  const found = ahead > 0 || left > 0 || right > 0;

  let turn = 0;
  if (ahead < left || ahead < right) {
    if (left > right) turn = -TURN_RATE;
    else if (right > left) turn = TURN_RATE;
    else turn = ((ant.id + (sim.tick >> 6)) & 1) === 0 ? TURN_RATE : -TURN_RATE;
  } else if (ahead === BLOCKED) {
    // Walled in on all three sides: swing round hard.
    turn = (ant.id & 1) === 0 ? TURN_RATE * 2 : -TURN_RATE * 2;
  }

  const jitter = (sim.rng.next() - 0.5) * WANDER * (found ? 0.35 : 1);
  ant.heading += turn + jitter;
  return found;
}

function sense(ant: Ant, sim: Simulation, field: PheromoneField, offset: number, seekFood: boolean): number {
  const angle = ant.heading + offset;
  const sx = Math.floor(ant.x + Math.cos(angle) * SENSE_DISTANCE);
  const sy = Math.floor(ant.y + Math.sin(angle) * SENSE_DISTANCE);
  if (!sim.world.isWalkable(Layer.Surface, sx, sy)) return BLOCKED;
  let value = field.sample(sx, sy);
  if (value < SIGNAL_FLOOR) value = 0;
  if (seekFood && sim.food.near(sx, sy)) value += FOOD_IN_SIGHT;
  return value;
}

/** Steps forward; if the way is blocked, veers to the nearest open direction instead. */
function advance(ant: Ant, sim: Simulation): void {
  if (tryStep(ant, sim, ant.heading)) return;
  const side = sim.rng.chance(0.5) ? 1 : -1;
  for (let k = 1; k <= 5; k++) {
    const a = ant.heading + side * k * 0.55;
    if (tryStep(ant, sim, a)) {
      ant.heading = a;
      return;
    }
    const b = ant.heading - side * k * 0.55;
    if (tryStep(ant, sim, b)) {
      ant.heading = b;
      return;
    }
  }
  ant.heading += Math.PI;
}

function tryStep(ant: Ant, sim: Simulation, heading: number): boolean {
  const nx = ant.x + Math.cos(heading) * ANT_SPEED;
  const ny = ant.y + Math.sin(heading) * ANT_SPEED;
  if (!sim.world.isWalkable(ant.layer, Math.floor(nx), Math.floor(ny))) return false;
  ant.x = nx;
  ant.y = ny;
  return true;
}

// --- Shared movement -------------------------------------------------------

/**
 * Walks one step down a distance field, towards whatever the field leads to.
 * Returns true once the ant is standing on a destination cell.
 */
function follow(ant: Ant, sim: Simulation, field: Uint16Array): boolean {
  const world = sim.world;
  const cx = Math.floor(ant.x);
  const cy = Math.floor(ant.y);
  if (field[world.index(cx, cy)] === 0) return true;

  const next = downhill(world, field, cx, cy);
  if (next < 0) {
    // Nowhere leads there from here; mill about rather than freeze.
    shuffle(ant, sim, ANT_SPEED, false);
    return false;
  }

  const tx = (next % world.width) + 0.5 + ant.lane;
  const ty = Math.floor(next / world.width) + 0.5 + ant.lane;
  const dx = tx - ant.x;
  const dy = ty - ant.y;
  const distance = Math.hypot(dx, dy);
  if (distance > 1e-6) {
    const step = Math.min(ANT_SPEED, distance);
    ant.heading = Math.atan2(dy, dx);
    ant.x += (dx / distance) * step;
    ant.y += (dy / distance) * step;
  }
  return false;
}

/** A small random step. With chamberOnly the ant will not wander out into the tunnels. */
function shuffle(ant: Ant, sim: Simulation, speed: number, chamberOnly: boolean): void {
  ant.heading += (sim.rng.next() - 0.5) * WANDER * 2;
  const nx = ant.x + Math.cos(ant.heading) * speed;
  const ny = ant.y + Math.sin(ant.heading) * speed;
  const cell = sim.world.get(ant.layer, Math.floor(nx), Math.floor(ny));
  const open = chamberOnly ? cell === Cell.Chamber : CELL_INFO[cell].walkable;
  if (open) {
    ant.x = nx;
    ant.y = ny;
  } else {
    ant.heading += Math.PI * (0.5 + sim.rng.next());
  }
}
