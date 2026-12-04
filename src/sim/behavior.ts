import { AntState, type Ant } from './ant';
import { downhill } from './flowfield';
import {
  ANT_SPEED,
  FOOD_TRAIL_FADE,
  GIVE_UP_AFTER,
  HOME_TRAIL_FADE,
  LOST_AFTER,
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
      if (follow(ant, sim, sim.fields.toChamber)) {
        ant.state = AntState.Unloading;
        ant.timer = 20 + sim.rng.int(50);
      }
      break;
    case AntState.Unloading:
      unload(ant, sim);
      break;
  }
}

// --- In the nest -----------------------------------------------------------

function rest(ant: Ant, sim: Simulation): void {
  if (--ant.timer <= 0) {
    ant.state = AntState.Leaving;
    return;
  }
  if (sim.rng.chance(0.3)) shuffle(ant, sim, ANT_SPEED * 0.5, true);
}

function unload(ant: Ant, sim: Simulation): void {
  shuffle(ant, sim, ANT_SPEED * 0.6, true);
  if (--ant.timer > 0) return;
  if (ant.carrying) {
    ant.carrying = false;
    sim.colony.foodStored++;
  }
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

function enterNest(ant: Ant): void {
  ant.place(Math.floor(ant.x) + 0.5, Math.floor(ant.y) + 0.5, Layer.Underground);
  ant.state = AntState.Storing;
}

// --- On the surface --------------------------------------------------------

function search(ant: Ant, sim: Simulation): void {
  const cx = Math.floor(ant.x);
  const cy = Math.floor(ant.y);
  ant.trailAge++;

  if (sim.food.takeNear(cx, cy)) {
    ant.carrying = true;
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

  if (ant.carrying) {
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
    if (follow(ant, sim, home)) enterNest(ant);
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
