import { describe, expect, it } from 'vitest';
import { AntState, Cargo } from './ant';
import { distanceField, UNREACHABLE } from './flowfield';
import { Nest } from './nest';
import { wantedNestArea } from './params';
import { Rng } from './rng';
import { Simulation } from './simulation';
import { Cell, Layer, type World } from './world';
import { generateWorld } from './worldgen';

const SEEDS = [1, 42, 1337];

function count(world: World, layer: Layer, cell: Cell): number {
  let n = 0;
  for (const c of world.cells[layer]) if (c === cell) n++;
  return n;
}

function entranceCells(world: World): number[] {
  return world.entrances.map((e) => world.index(e.x, e.y));
}

/** Digs every planned cell the way ants would: only cells touching open space, one at a time. */
function digEverything(world: World, nest: Nest): void {
  for (let guard = 0; nest.pending > 0 && guard < 10_000; guard++) {
    nest.rebuildDigField();
    expect(nest.sites).toBeGreaterThan(0);
    const stand = nest.digField.indexOf(0);
    expect(stand).toBeGreaterThanOrEqual(0);
    const x = stand % world.width;
    const cell = nest.claimNear(x, (stand - x) / world.width);
    expect(cell).toBeGreaterThanOrEqual(0);
    nest.finishDig(cell);
  }
  expect(nest.pending).toBe(0);
}

describe('Nest planning', () => {
  it.each(SEEDS)('seed %i: starts with the founding chamber and nothing planned', (seed) => {
    const world = generateWorld({ width: 160, height: 160, seed });
    const nest = new Nest(world);
    expect(nest.chambers).toHaveLength(1);
    expect(nest.chambers[0].remaining).toBe(0);
    expect(nest.chambers[0].cells.length).toBe(count(world, Layer.Underground, Cell.Chamber));
    expect(nest.pending).toBe(0);
    expect(nest.sites).toBe(0);
  });

  it.each(SEEDS)('seed %i: plans only soil, and keeps it clear of the map edge', (seed) => {
    const world = generateWorld({ width: 160, height: 160, seed });
    const nest = new Nest(world);
    const rng = new Rng(seed);
    for (let i = 0; i < 5; i++) nest.plan(rng);
    expect(nest.pending).toBeGreaterThan(0);

    for (let i = 0; i < nest.planned.length; i++) {
      if (nest.planned[i] === 0) continue;
      expect(world.cells[Layer.Underground][i]).toBe(Cell.Soil);
      expect([Cell.Tunnel, Cell.Chamber]).toContain(nest.planned[i]);
      const x = i % world.width;
      const y = (i - x) / world.width;
      expect(x).toBeGreaterThanOrEqual(3);
      expect(y).toBeGreaterThanOrEqual(3);
      expect(x).toBeLessThan(world.width - 3);
      expect(y).toBeLessThan(world.height - 3);
    }
  });

  it.each(SEEDS)('seed %i: everything planned can be dug, and the result is one connected nest', (seed) => {
    const world = generateWorld({ width: 160, height: 160, seed });
    const nest = new Nest(world);
    const rng = new Rng(seed);
    const before = nest.open.length;

    for (let round = 0; round < 12; round++) {
      nest.plan(rng);
      digEverything(world, nest);
    }

    expect(nest.open.length).toBeGreaterThan(before + 100);
    expect(nest.chambers.length).toBeGreaterThan(3);
    for (const chamber of nest.chambers) {
      expect(chamber.remaining).toBe(0);
      for (const cell of chamber.cells) expect(world.cells[Layer.Underground][cell]).toBe(Cell.Chamber);
    }

    // Every dug cell can be walked to from the entrance.
    const toEntrance = distanceField(world, Layer.Underground, entranceCells(world));
    for (const cell of nest.open) expect(toEntrance[cell]).not.toBe(UNREACHABLE);

    // And every finished chamber can be walked to from the entrance.
    nest.rebuildChamberFields();
    const entrance = entranceCells(world)[0];
    for (const chamber of nest.chambers) expect(chamber.field[entrance]).not.toBe(UNREACHABLE);
  });

  it('never lets two ants claim the same cell', () => {
    const world = generateWorld({ width: 160, height: 160, seed: 5 });
    const nest = new Nest(world);
    nest.plan(new Rng(5));
    nest.rebuildDigField();
    const stand = nest.digField.indexOf(0);
    const x = stand % world.width;
    const y = (stand - x) / world.width;

    const claims = new Set<number>();
    for (let i = 0; i < 6; i++) {
      const cell = nest.claimNear(x, y);
      if (cell < 0) break;
      expect(claims.has(cell)).toBe(false);
      claims.add(cell);
    }
    expect(claims.size).toBeGreaterThan(0);
    // With every reachable cell claimed there is nothing left to walk to from here.
    nest.rebuildDigField();
    expect(nest.digField[stand]).not.toBe(0);
  });

  it('picks only finished chambers at random', () => {
    const world = generateWorld({ width: 160, height: 160, seed: 9 });
    const nest = new Nest(world);
    const rng = new Rng(9);
    for (let i = 0; i < 6; i++) nest.plan(rng);
    for (let i = 0; i < 50; i++) expect(nest.randomChamber(rng)).toBe(0);
  });
});

describe('nest building by the colony', () => {
  it.each(SEEDS)('seed %i: ants dig the nest out and pile the soil on the mound', (seed) => {
    const sim = new Simulation(seed, { ants: 240, lifecycle: false, environment: false, predators: false });
    const areaAtStart = sim.nestArea;
    const moundAtStart = count(sim.world, Layer.Surface, Cell.Mound);

    for (let tick = 0; tick < 8000; tick++) {
      sim.step();
      if (tick % 100 !== 0) continue;
      // Each cell being dug has exactly one ant on it.
      let claimed = 0;
      for (const c of sim.nest.claimed) claimed += c;
      const digging = sim.colony.ants.filter((ant) => ant.state === AntState.Digging).length;
      expect(claimed).toBe(digging);
    }

    expect(sim.nestArea).toBeGreaterThan(areaAtStart + 100);
    expect(sim.nest.chambers.filter((chamber) => chamber.remaining === 0).length).toBeGreaterThan(1);
    expect(count(sim.world, Layer.Surface, Cell.Mound)).toBeGreaterThan(moundAtStart + 20);

    for (const cell of sim.nest.open) expect(sim.fields.toEntrance[cell]).not.toBe(UNREACHABLE);

    // Food brought in is all lying in chambers, apart from loads still being carried to one.
    const inHand = sim.colony.ants.filter((ant) => ant.cargo === Cargo.Food && ant.layer === Layer.Underground).length;
    expect(sim.stores.total + inHand).toBe(sim.colony.stats.foodDelivered);
    for (let i = 0; i < sim.stores.amounts.length; i++) {
      if (sim.stores.amounts[i] > 0) expect(sim.world.cells[Layer.Underground][i]).toBe(Cell.Chamber);
    }
  });

  it('stops digging once the nest is big enough', () => {
    const sim = new Simulation(3, { ants: 40, piles: 0, foodSpawns: false, lifecycle: false, environment: false, predators: false });
    const wanted = wantedNestArea(40, 0);
    for (let tick = 0; tick < 14_000; tick++) sim.step();

    expect(sim.nestArea).toBeGreaterThanOrEqual(wanted);
    expect(sim.nest.pending).toBe(0);

    const settled = sim.nestArea;
    for (let tick = 0; tick < 2000; tick++) sim.step();
    expect(sim.nestArea).toBe(settled);
    expect(sim.colony.diggers).toBe(0);
  });
});
