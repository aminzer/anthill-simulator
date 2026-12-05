import { describe, expect, it } from 'vitest';
import { AntState, Fate } from './ant';
import { BroodStage, type Mouth } from './colony';
import { removeAnt } from './lifecycle';
import { EGG_TICKS, LARVA_STARVES_AFTER, LARVA_TICKS, LAY_EVERY, PUPA_TICKS, YOUNG_AGE } from './params';
import { Simulation } from './simulation';

/** No food anywhere and none on the way. */
const BARREN = { piles: 0, stores: 0, foodSpawns: false } as const;

function run(sim: Simulation, ticks: number): void {
  for (let i = 0; i < ticks; i++) sim.step();
}

/** Steps until the condition holds; fails the test if it never does. */
function runUntil(sim: Simulation, limit: number, done: () => boolean): void {
  for (let i = 0; i < limit && !done(); i++) sim.step();
  expect(done()).toBe(true);
}

describe('the queen and her brood', () => {
  it('starts with a living queen in the founding chamber', () => {
    const sim = new Simulation(4);
    const queen = sim.colony.queen!;
    expect(queen.alive).toBe(true);
    const cell = sim.world.index(Math.floor(queen.x), Math.floor(queen.y));
    expect(sim.nest.nursery!.cells).toContain(cell);
    expect(sim.population).toBe(sim.colony.ants.length + 1);
  });

  it('has no queen and no brood when the life cycle is off', () => {
    const sim = new Simulation(4, { lifecycle: false, environment: false, predators: false });
    run(sim, 2000);
    expect(sim.colony.queen).toBeNull();
    expect(sim.colony.brood).toHaveLength(0);
    expect(sim.colony.ants).toHaveLength(100);
    expect(sim.extinct).toBe(false);
  });

  it('takes an egg through larva and pupa to a new worker, if the larva is fed', () => {
    // No workers, so the test does the nursing itself.
    const sim = new Simulation(4, { ants: 0, piles: 0, foodSpawns: false });
    const { colony } = sim;

    run(sim, LAY_EVERY);
    expect(colony.brood).toHaveLength(1);
    expect(colony.stats.eggsLaid).toBe(1);
    const first = colony.brood[0];
    expect(first.stage).toBe(BroodStage.Egg);
    expect(first.hungry).toBe(false);

    run(sim, EGG_TICKS);
    expect(first.stage).toBe(BroodStage.Larva);
    expect(first.hungry).toBe(true);

    const feedTheHungry = (): void => {
      for (const item of colony.brood) if (item.hungry) item.feed();
    };
    for (let i = 0; i < LARVA_TICKS + 5; i++) {
      feedTheHungry();
      sim.step();
    }
    expect(first.stage).toBe(BroodStage.Pupa);
    expect(first.hungry).toBe(false);
    expect(colony.ants).toHaveLength(0);

    for (let i = 0; i < PUPA_TICKS; i++) {
      feedTheHungry();
      sim.step();
    }
    expect(first.alive).toBe(false);
    expect(colony.stats.born).toBeGreaterThanOrEqual(1);
    expect(colony.ants.length).toBe(colony.stats.born);
    const worker = colony.ants[0];
    expect(Number.isFinite(worker.lifespan)).toBe(true);
    expect(worker.age).toBeLessThan(PUPA_TICKS);
  });

  it('loses larvae that nobody feeds', () => {
    const sim = new Simulation(4, { ants: 0, piles: 0, foodSpawns: false });
    run(sim, LAY_EVERY);
    const first = sim.colony.brood[0];
    run(sim, EGG_TICKS + LARVA_STARVES_AFTER + 5);
    expect(first.alive).toBe(false);
    expect(sim.colony.stats.broodLost).toBeGreaterThanOrEqual(1);
    expect(sim.colony.stats.born).toBe(0);
  });

  it('keeps the brood within what the nursery can hold', () => {
    const sim = new Simulation(4);
    const room = sim.nest.nursery!.cells.length * 2;
    for (let tick = 0; tick < 9000; tick++) {
      sim.step();
      if (tick % 50 === 0) expect(sim.colony.brood.length).toBeLessThanOrEqual(room);
    }
  });
});

describe('a colony with food', () => {
  it.each([3, 42])('seed %i: feeds its queen, raises workers and stays alive', (seed) => {
    const sim = new Simulation(seed);
    const { colony } = sim;
    const founders = colony.ants.length;

    for (let tick = 0; tick < 12_000; tick++) {
      sim.step();
      if (tick % 200 !== 0) continue;

      // Every meal on its way is for one mouth, and every waiting mouth has one worker coming.
      const promised = new Set<Mouth>();
      for (const ant of colony.ants) {
        if (!ant.mouth || !ant.mouth.alive) continue;
        expect(ant.state).toBe(AntState.Feeding);
        expect(ant.mouth.reserved).toBe(true);
        expect(promised.has(ant.mouth)).toBe(false);
        promised.add(ant.mouth);
      }
      const reserved = colony.brood.filter((item) => item.reserved).length + (colony.queen!.reserved ? 1 : 0);
      expect(reserved).toBe(promised.size);

      for (const ant of colony.ants) expect(ant.energy).toBeGreaterThan(0);
    }

    expect(colony.queen!.alive).toBe(true);
    expect(colony.stats.eggsLaid).toBeGreaterThan(10);
    expect(colony.stats.born).toBeGreaterThan(5);
    expect(colony.stats.foodDelivered).toBeGreaterThan(100);
    // Hardly anyone goes hungry while there is food around.
    expect(colony.stats.starved).toBeLessThan(founders * 0.1);
    // Every worker is accounted for.
    const { born, starved, diedOfAge, killed } = colony.stats;
    expect(colony.ants.length).toBe(founders + born - starved - diedOfAge - killed);
    expect(sim.extinct).toBe(false);
  });
});

describe('a colony without food', () => {
  it('lays nothing, starves and dies out', () => {
    const sim = new Simulation(5, BARREN);
    const founders = sim.colony.ants.length;
    expect(sim.extinct).toBe(false);

    runUntil(sim, 16_000, () => sim.extinct);

    const { stats, queen } = sim.colony;
    expect(queen!.alive).toBe(false);
    expect(sim.colony.ants).toHaveLength(0);
    expect(stats.eggsLaid).toBe(0);
    expect(stats.starved + stats.diedOfAge + stats.killed).toBe(founders);
    expect(stats.starved).toBeGreaterThan(founders * 0.8);
    expect(sim.population).toBe(0);

    // An empty world keeps ticking without trouble.
    run(sim, 500);
    expect(sim.colony.diggers).toBe(0);
  });
});

describe('death', () => {
  it('takes an ant at the end of its lifespan', () => {
    const sim = new Simulation(6);
    const ant = sim.colony.ants[0];
    ant.lifespan = ant.age + 3;
    run(sim, 2);
    expect(sim.colony.ants).toContain(ant);
    run(sim, 1);
    expect(sim.colony.ants).not.toContain(ant);
    expect(sim.colony.stats.diedOfAge).toBe(1);
    expect(sim.colony.stats.starved).toBe(0);
    expect(ant.fate).toBe(Fate.OldAge);
  });

  it('takes an ant that runs out of energy', () => {
    const sim = new Simulation(6);
    const ant = sim.colony.ants[0];
    ant.energy = 1;
    run(sim, 1);
    expect(sim.colony.ants).not.toContain(ant);
    expect(sim.colony.stats.starved).toBe(1);
    expect(ant.fate).toBe(Fate.Hunger);
  });

  it('keeps young workers in the nest until they are old enough to forage', () => {
    // Plenty in the stores, so nobody has to go out for a meal.
    const sim = new Simulation(6, { ants: 30, stores: 4000, environment: false, predators: false });
    const { ants } = sim.colony;
    for (const ant of ants) {
      ant.age = 0;
      ant.lifespan = Infinity;
    }
    const foragers = (): number => sim.colony.census[AntState.Searching];

    for (let tick = 0; tick < YOUNG_AGE - 1; tick++) {
      sim.step();
      if (foragers() > 0) break;
    }
    expect(foragers()).toBe(0);
    expect(sim.tick).toBe(YOUNG_AGE - 1);

    // Once they come of age, the first of them go looking for food.
    runUntil(sim, 3000, () => foragers() > 0);
  });

  it('frees the cell a dying digger had claimed', () => {
    const sim = new Simulation(6);
    const digging = (): number => sim.colony.ants.findIndex((ant) => ant.state === AntState.Digging);
    runUntil(sim, 6000, () => digging() >= 0);

    const index = digging();
    const cell = sim.colony.ants[index].digCell;
    expect(sim.nest.claimed[cell]).toBe(1);
    removeAnt(sim, index, Fate.OldAge);
    expect(sim.nest.claimed[cell]).toBe(0);
    // The cell is still planned, so another ant can take the job over.
    expect(sim.nest.planned[cell]).not.toBe(0);
  });

  it('frees the mouth a dying nurse was on her way to', () => {
    const sim = new Simulation(6);
    const nursing = (): number => sim.colony.ants.findIndex((ant) => ant.mouth !== null);
    runUntil(sim, 6000, () => nursing() >= 0);

    const index = nursing();
    const mouth = sim.colony.ants[index].mouth!;
    expect(mouth.reserved).toBe(true);
    removeAnt(sim, index, Fate.OldAge);
    expect(mouth.reserved).toBe(false);
  });
});
