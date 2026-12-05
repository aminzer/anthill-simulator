import { Ant, AntState, Fate } from './ant';
import { Brood, BroodStage, type Queen } from './colony';
import {
  ANT_MAX_ENERGY,
  EGG_TICKS,
  LARVA_STARVES_AFTER,
  LARVA_TICKS,
  LAY_COST,
  LAY_EVERY,
  LAY_FULL_STORES_PER_ANT,
  LAY_MIN_STORES_PER_ANT,
  LAY_RESERVE,
  LIFESPAN_MAX,
  LIFESPAN_MIN,
  MAX_ANTS,
  PUPA_TICKS,
  QUEEN_DRAIN,
} from './params';
import type { Simulation } from './simulation';
import { Layer } from './world';

/** The nursery holds at most this many brood per cell of floor. */
const BROOD_PER_CELL = 2;

/** One tick of the queen and the brood: she burns energy and lays, eggs and larvae grow, pupae hatch. */
export function updateLifecycle(sim: Simulation): void {
  const colony = sim.colony;
  const queen = colony.queen;

  if (queen && queen.alive) {
    queen.energy -= QUEEN_DRAIN;
    if (queen.energy <= 0) queen.alive = false;
    else if (sim.tick % LAY_EVERY === 0) layEgg(sim, queen);
  }

  const brood = colony.brood;
  for (let i = brood.length - 1; i >= 0; i--) {
    const item = brood[i];
    let gone = false;

    if (item.stage === BroodStage.Egg) {
      if (++item.age >= EGG_TICKS) item.stage = BroodStage.Larva;
    } else if (item.stage === BroodStage.Larva) {
      if (item.fed > 0) {
        // A fed larva grows; a hungry one just waits.
        item.fed--;
        if (++item.growth >= LARVA_TICKS) {
          item.stage = BroodStage.Pupa;
          item.age = 0;
        }
      } else if (++item.hungryFor > LARVA_STARVES_AFTER) {
        colony.stats.broodLost++;
        gone = true;
      }
    } else if (++item.age >= PUPA_TICKS) {
      spawnAnt(sim, item.x, item.y);
      colony.stats.born++;
      gone = true;
    }

    if (gone) {
      item.alive = false;
      brood[i] = brood[brood.length - 1];
      brood.pop();
    }
  }

  let hungry = queen && queen.hungry && !queen.reserved ? 1 : 0;
  for (const item of brood) if (item.hungry && !item.reserved) hungry++;
  colony.hungryMouths = hungry;
}

/**
 * The queen lays if she is well fed, there is room in the nursery, and the stores
 * can support more mouths. How freely depends on the food stored per worker: flat
 * out when there is plenty, less often the leaner it gets, and not at all when it
 * is nearly gone. This is what keeps the colony's size in step with its food.
 */
function layEgg(sim: Simulation, queen: Queen): void {
  const colony = sim.colony;
  const nursery = sim.nest.nursery;
  if (!nursery) return;
  if (queen.energy < LAY_COST + LAY_RESERVE) return;
  if (colony.ants.length + colony.brood.length >= MAX_ANTS) return;
  if (colony.brood.length >= nursery.cells.length * BROOD_PER_CELL) return;

  const perWorker = sim.stores.total / Math.max(1, colony.ants.length);
  const chance = (perWorker - LAY_MIN_STORES_PER_ANT) / (LAY_FULL_STORES_PER_ANT - LAY_MIN_STORES_PER_ANT);
  if (!sim.rng.chance(Math.max(0, Math.min(1, chance)))) return;

  const cell = nursery.cells[sim.rng.int(nursery.cells.length)];
  const width = sim.world.width;
  const x = (cell % width) + 0.5 + sim.rng.range(-0.3, 0.3);
  const y = Math.floor(cell / width) + 0.5 + sim.rng.range(-0.3, 0.3);
  colony.brood.push(new Brood(x, y));
  queen.energy -= LAY_COST;
  queen.eggsLaid++;
  colony.stats.eggsLaid++;
}

/** Adds a worker to the colony, resting underground at (x, y). */
export function spawnAnt(sim: Simulation, x: number, y: number): Ant {
  const rng = sim.rng;
  const ant = new Ant(
    sim.colony.newId(),
    x,
    y,
    rng.range(0, Math.PI * 2),
    Layer.Underground,
    AntState.Resting,
    rng.range(-0.3, 0.3),
  );
  ant.timer = 60 + rng.int(120);
  ant.lifespan = rng.range(LIFESPAN_MIN, LIFESPAN_MAX);
  ant.energy = ANT_MAX_ENERGY * 0.75;
  sim.colony.ants.push(ant);
  return ant;
}

/** Removes the ant at the given position in the colony's list, freeing whatever it had reserved. */
export function removeAnt(sim: Simulation, index: number, fate: Exclude<Fate, typeof Fate.Alive>): void {
  const ants = sim.colony.ants;
  const ant = ants[index];
  ant.fate = fate;
  sim.nest.release(ant.digCell);
  if (ant.mouth) ant.mouth.reserved = false;
  ants[index] = ants[ants.length - 1];
  ants.pop();
}
