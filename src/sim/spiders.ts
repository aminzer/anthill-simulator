import { Fate } from './ant';
import { downhill, UNREACHABLE, uphill } from './flowfield';
import { placePile } from './food';
import { removeAnt } from './lifecycle';
import {
  FOOD_PER_CELL,
  SPIDER_APPETITE,
  SPIDER_BITE_EVERY,
  SPIDER_CHECK_EVERY,
  SPIDER_DETOUR,
  SPIDER_FIRST_AFTER,
  SPIDER_HEALTH,
  SPIDER_LEAVE_TICKS,
  SPIDER_MAX_STAY,
  SPIDER_MIN_COLONY,
  SPIDER_PROWL_RADIUS,
  SPIDER_REACH,
  SPIDER_SENSE,
  SPIDER_SPAWN_CHANCE,
  SPIDER_SPAWN_DISTANCE,
  SPIDER_SPEED,
  WANDER,
} from './params';
import type { Simulation } from './simulation';
import { CELL_INFO, Layer, type World } from './world';

/** A hunting spider on the surface. It picks ants off one at a time until it is full, driven off or killed. */
export class Spider {
  readonly id: number;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  heading: number;
  health = SPIDER_HEALTH;
  /** Ants eaten so far. */
  eaten = 0;
  /** Ticks since it turned up. */
  age = 0;
  /** Ticks until it can bite again. */
  cooldown = SPIDER_BITE_EVERY;
  /** Ticks left before a departing spider is gone; 0 while it is still hunting. */
  leaving = 0;
  alive = true;

  constructor(id: number, x: number, y: number, heading: number) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.prevX = x;
    this.prevY = y;
    this.heading = heading;
  }

  /** True while it is a danger to ants, and so worth attacking. */
  get hunting(): boolean {
    return this.alive && this.leaving === 0;
  }
}

/** One tick for every spider, and now and then the arrival of a new one. */
export function updateSpiders(sim: Simulation): void {
  if (sim.tick % SPIDER_CHECK_EVERY === 0) maybeSpawn(sim);

  const spiders = sim.spiders;
  for (let i = spiders.length - 1; i >= 0; i--) {
    const spider = spiders[i];
    spider.prevX = spider.x;
    spider.prevY = spider.y;
    spider.age++;

    if (spider.health <= 0) {
      // The ants won. What is left of it is food.
      placePile(sim.world, sim.food, Math.floor(spider.x), Math.floor(spider.y), 1, FOOD_PER_CELL);
      sim.colony.stats.spidersKilled++;
      remove(sim, i);
      continue;
    }

    if (spider.leaving > 0) {
      if (--spider.leaving === 0) remove(sim, i);
      else walkAway(spider, sim);
      continue;
    }

    // Full, out of patience, or caught by nightfall or rain: time to go.
    if (spider.eaten >= SPIDER_APPETITE || spider.age > SPIDER_MAX_STAY || sim.env.shelter) {
      spider.leaving = SPIDER_LEAVE_TICKS;
      continue;
    }

    hunt(spider, sim);
  }
}

/** Puts a spider on the map. Without a position it turns up somewhere far from the nest. */
export function spawnSpider(sim: Simulation, x?: number, y?: number): Spider | null {
  if (x === undefined || y === undefined) {
    let cell = -1;
    for (let distance = SPIDER_SPAWN_DISTANCE; cell < 0 && distance >= 10; distance -= 20) {
      cell = sim.pickSurfaceCell(distance);
    }
    if (cell < 0) return null;
    x = (cell % sim.world.width) + 0.5;
    y = Math.floor(cell / sim.world.width) + 0.5;
  }
  const spider = new Spider(sim.colony.newId(), x, y, sim.rng.range(0, Math.PI * 2));
  sim.spiders.push(spider);
  return spider;
}

/** A spider wanders in on a dry day, one at a time, once the colony is big enough to bear it. */
function maybeSpawn(sim: Simulation): void {
  if (sim.spiders.length > 0) return;
  if (sim.tick < SPIDER_FIRST_AFTER) return;
  if (sim.colony.ants.length < SPIDER_MIN_COLONY) return;
  if (sim.env.light < 1 || sim.env.rain > 0) return;
  if (!sim.rng.chance(SPIDER_SPAWN_CHANCE)) return;
  spawnSpider(sim);
}

function remove(sim: Simulation, index: number): void {
  const spiders = sim.spiders;
  spiders[index].alive = false;
  spiders[index] = spiders[spiders.length - 1];
  spiders.pop();
}

/** Goes for the nearest ant in sight, or prowls towards the nest to find some. */
function hunt(spider: Spider, sim: Simulation): void {
  const ants = sim.colony.ants;
  let nearest = -1;
  let nearestSquared = SPIDER_SENSE * SPIDER_SENSE;
  for (let i = 0; i < ants.length; i++) {
    const ant = ants[i];
    if (ant.layer !== Layer.Surface) continue;
    const dx = ant.x - spider.x;
    const dy = ant.y - spider.y;
    const squared = dx * dx + dy * dy;
    if (squared < nearestSquared) {
      nearestSquared = squared;
      nearest = i;
    }
  }

  if (spider.cooldown > 0) spider.cooldown--;

  const world = sim.world;

  if (nearest >= 0) {
    const target = ants[nearest];
    if (nearestSquared <= SPIDER_REACH * SPIDER_REACH) {
      // In reach: it stands its ground and bites when it can.
      spider.heading = Math.atan2(target.y - spider.y, target.x - spider.x);
      if (spider.cooldown === 0) {
        removeAnt(sim, nearest, Fate.Spider);
        sim.colony.stats.killed++;
        spider.eaten++;
        spider.cooldown = SPIDER_BITE_EVERY;
      }
      return;
    }
    if (clearRun(world, spider.x, spider.y, target.x, target.y)) {
      spider.heading = Math.atan2(target.y - spider.y, target.x - spider.x);
      step(spider, sim, SPIDER_SPEED);
      return;
    }
    // Water or rock lies between them. Running straight at the ant would leave the spider
    // twitching against the edge, so it takes the shortest way round to whichever ant is
    // nearest on foot. If none can be reached by a short walk, it goes back to prowling.
    const next = wayRound(spider, sim);
    if (next >= 0) {
      headFor(spider, world, next);
      step(spider, sim, SPIDER_SPEED);
      return;
    }
  }

  // Nobody to go for. Ants are thickest around the nest, so drift that way, then roam.
  const cx = Math.floor(spider.x);
  const cy = Math.floor(spider.y);
  const home = sim.fields.surfaceHome;
  const steps = home[world.index(cx, cy)];
  if (steps !== UNREACHABLE && steps > SPIDER_PROWL_RADIUS) {
    const next = downhill(world, home, cx, cy);
    if (next >= 0) headFor(spider, world, next);
  } else {
    spider.heading += (sim.rng.next() - 0.5) * WANDER;
  }
  step(spider, sim, SPIDER_SPEED * 0.7);
}

/**
 * Heads away from the nest over ground it can walk on: each step is to a cell further
 * from the nest by foot, so a lake or a boulder in the way is walked round. Where there
 * is nowhere further to go, such as the tip of a spit of land, it mills about.
 */
function walkAway(spider: Spider, sim: Simulation): void {
  const world = sim.world;
  const next = uphill(world, sim.fields.surfaceHome, Math.floor(spider.x), Math.floor(spider.y));
  if (next >= 0) headFor(spider, world, next);
  else spider.heading += (sim.rng.next() - 0.5) * WANDER;
  step(spider, sim, SPIDER_SPEED * 1.4);
}

/** Turns the spider towards the middle of a cell. */
function headFor(spider: Spider, world: World, cell: number): void {
  const tx = (cell % world.width) + 0.5;
  const ty = Math.floor(cell / world.width) + 0.5;
  spider.heading = Math.atan2(ty - spider.y, tx - spider.x);
}

/** True if the straight line between two points crosses only ground that can be walked on. */
function clearRun(world: World, x0: number, y0: number, x1: number, y1: number): boolean {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const samples = Math.ceil(Math.hypot(dx, dy) / 0.4);
  for (let i = 1; i < samples; i++) {
    const t = i / samples;
    if (!world.isWalkable(Layer.Surface, Math.floor(x0 + dx * t), Math.floor(y0 + dy * t))) return false;
  }
  return true;
}

// Scratch space for wayRound, shared between calls. A cell counts as visited or as
// holding prey only if it carries the stamp of the current call, so nothing needs clearing.
let scratchSize = 0;
let visited = new Uint32Array(0);
let prey = new Uint32Array(0);
let firstStep = new Int32Array(0);
let depth = new Uint16Array(0);
let frontier = new Int32Array(0);
let stamp = 0;

/**
 * Finds the ant the spider can smell that is nearest on foot, searching outwards cell by
 * cell from where the spider stands. Returns the first cell of the way there, or -1 if no
 * such ant is within SPIDER_DETOUR steps.
 */
function wayRound(spider: Spider, sim: Simulation): number {
  const world = sim.world;
  const { width, height } = world;
  const size = width * height;
  if (scratchSize !== size) {
    scratchSize = size;
    visited = new Uint32Array(size);
    prey = new Uint32Array(size);
    firstStep = new Int32Array(size);
    depth = new Uint16Array(size);
    frontier = new Int32Array(size);
    stamp = 0;
  }
  stamp++;

  for (const ant of sim.colony.ants) {
    if (ant.layer !== Layer.Surface) continue;
    if (Math.hypot(ant.x - spider.x, ant.y - spider.y) >= SPIDER_SENSE) continue;
    prey[world.index(Math.floor(ant.x), Math.floor(ant.y))] = stamp;
  }

  const cells = world.cells[Layer.Surface];
  const start = world.index(Math.floor(spider.x), Math.floor(spider.y));
  visited[start] = stamp;
  depth[start] = 0;
  firstStep[start] = -1;
  let head = 0;
  let tail = 0;
  frontier[tail++] = start;

  while (head < tail) {
    const cell = frontier[head++];
    if (prey[cell] === stamp && cell !== start) return firstStep[cell];
    const d = depth[cell];
    if (d >= SPIDER_DETOUR) continue;
    const x = cell % width;

    const visit = (next: number): void => {
      if (visited[next] === stamp || !CELL_INFO[cells[next]].walkable) return;
      visited[next] = stamp;
      depth[next] = d + 1;
      firstStep[next] = cell === start ? next : firstStep[cell];
      frontier[tail++] = next;
    };
    if (x > 0) visit(cell - 1);
    if (x < width - 1) visit(cell + 1);
    if (cell >= width) visit(cell - width);
    if (cell < size - width) visit(cell + width);
  }
  return -1;
}

/** Moves along the heading, veering round anything it cannot walk on. */
function step(spider: Spider, sim: Simulation, speed: number): void {
  for (let k = 0; k <= 4; k++) {
    for (const side of k === 0 ? [1] : [1, -1]) {
      const heading = spider.heading + side * k * 0.6;
      const nx = spider.x + Math.cos(heading) * speed;
      const ny = spider.y + Math.sin(heading) * speed;
      if (!sim.world.isWalkable(Layer.Surface, Math.floor(nx), Math.floor(ny))) continue;
      spider.x = nx;
      spider.y = ny;
      spider.heading = heading;
      return;
    }
  }
  spider.heading += Math.PI * (0.5 + sim.rng.next());
}
