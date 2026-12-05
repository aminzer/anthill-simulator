import { describe, expect, it } from 'vitest';
import { AntState, Cargo } from './ant';
import { distanceField, downhill, UNREACHABLE } from './flowfield';
import { FoodMap, placePile } from './food';
import { evaporationFactor, PheromoneField } from './pheromones';
import { Simulation } from './simulation';
import { Cell, Layer, World } from './world';

describe('PheromoneField', () => {
  it('keeps the stronger of two marks instead of adding them', () => {
    const field = new PheromoneField(8, 8);
    field.deposit(3, 3, 0.4);
    field.deposit(3, 3, 0.9);
    field.deposit(3, 3, 0.2);
    expect(field.at(3, 3)).toBeCloseTo(0.9);
  });

  it('sums the 3×3 block and ignores cells off the map', () => {
    const field = new PheromoneField(8, 8);
    field.deposit(0, 0, 0.5);
    field.deposit(1, 1, 0.25);
    field.deposit(3, 3, 1);
    expect(field.sample(0, 0)).toBeCloseTo(0.75);
    expect(field.sample(2, 2)).toBeCloseTo(1.25);
    field.deposit(-1, 0, 1);
    field.deposit(8, 8, 1);
    expect(field.at(-1, 0)).toBe(0);
  });

  it('halves after one half-life and eventually vanishes', () => {
    const field = new PheromoneField(4, 4);
    field.deposit(1, 1, 1);
    const factor = evaporationFactor(8, 80);
    for (let i = 0; i < 10; i++) field.evaporate(factor);
    expect(field.at(1, 1)).toBeCloseTo(0.5);
    for (let i = 0; i < 200; i++) field.evaporate(factor);
    expect(field.at(1, 1)).toBe(0);
  });
});

describe('FoodMap', () => {
  it('tracks the total as food is added and taken', () => {
    const food = new FoodMap(8, 8);
    expect(food.add(2, 2, 3)).toBe(3);
    expect(food.total).toBe(3);
    expect(food.near(3, 3)).toBe(true);
    expect(food.near(5, 5)).toBe(false);
    expect(food.takeNear(3, 3)).toBe(true);
    expect(food.takeNear(1, 2)).toBe(true);
    expect(food.takeNear(2, 2)).toBe(true);
    expect(food.takeNear(2, 2)).toBe(false);
    expect(food.total).toBe(0);
  });

  it('caps a cell and reports what actually fitted', () => {
    const food = new FoodMap(4, 4);
    expect(food.add(1, 1, 200)).toBe(200);
    expect(food.add(1, 1, 200)).toBe(55);
    expect(food.total).toBe(255);
  });

  it('only places piles on walkable ground', () => {
    const world = new World(16, 16);
    for (let x = 0; x < 16; x++) world.set(Layer.Surface, x, 8, Cell.Water);
    const food = new FoodMap(16, 16);
    const placed = placePile(world, food, 8, 8, 2, 5);
    expect(placed).toBe(food.total);
    for (let x = 0; x < 16; x++) expect(food.at(x, 8)).toBe(0);
    expect(food.at(8, 7)).toBe(5);
  });
});

describe('distanceField', () => {
  // A 7×5 underground map with a U-shaped tunnel: down the left, along the bottom, up the right.
  function uTunnel(): World {
    const world = new World(7, 5);
    for (let y = 0; y <= 4; y++) {
      world.set(Layer.Underground, 1, y, Cell.Tunnel);
      world.set(Layer.Underground, 5, y, Cell.Tunnel);
    }
    for (let x = 1; x <= 5; x++) world.set(Layer.Underground, x, 4, Cell.Tunnel);
    return world;
  }

  it('measures walking distance around obstacles', () => {
    const world = uTunnel();
    const field = distanceField(world, Layer.Underground, [world.index(1, 0)]);
    expect(field[world.index(1, 0)]).toBe(0);
    expect(field[world.index(1, 4)]).toBe(4);
    expect(field[world.index(5, 4)]).toBe(8);
    expect(field[world.index(5, 0)]).toBe(12);
    expect(field[world.index(3, 2)]).toBe(UNREACHABLE);
  });

  it('leads step by step to the source', () => {
    const world = uTunnel();
    const field = distanceField(world, Layer.Underground, [world.index(1, 0)]);
    let cell = world.index(5, 0);
    let steps = 0;
    while (field[cell] !== 0 && steps < 50) {
      cell = downhill(world, field, cell % world.width, Math.floor(cell / world.width));
      expect(cell).toBeGreaterThanOrEqual(0);
      expect(world.isWalkable(Layer.Underground, cell % world.width, Math.floor(cell / world.width))).toBe(true);
      steps++;
    }
    expect(field[cell]).toBe(0);
    expect(downhill(world, field, 1, 0)).toBe(-1);
  });
});

describe('foraging', () => {
  const SEEDS = [1, 42, 1337];

  it.each(SEEDS)('seed %i: the colony brings food home and nobody walks through walls', (seed) => {
    const sim = new Simulation(seed, { lifecycle: false, environment: false, predators: false });
    const foodAtStart = sim.food.total;
    let seenOnSurface = false;

    for (let tick = 0; tick < 9000; tick++) {
      sim.step();
      if (tick % 50 !== 0) continue;
      for (const ant of sim.colony.ants) {
        expect(sim.world.isWalkable(ant.layer, Math.floor(ant.x), Math.floor(ant.y))).toBe(true);
        if (ant.layer === Layer.Surface) seenOnSurface = true;
      }
    }

    expect(seenOnSurface).toBe(true);
    expect(sim.stores.total).toBeGreaterThan(50);

    // Food is neither created nor lost on the way home (spawned piles aside).
    const carried = sim.colony.ants.filter((ant) => ant.cargo === Cargo.Food).length;
    expect(sim.stores.total + carried + sim.food.total).toBeGreaterThanOrEqual(foodAtStart);
  });

  it('ants only carry food while heading home or unloading', () => {
    const sim = new Simulation(7, { lifecycle: false, environment: false, predators: false });
    for (let tick = 0; tick < 4000; tick++) sim.step();
    for (const ant of sim.colony.ants) {
      if (ant.cargo !== Cargo.Food) continue;
      expect([AntState.Returning, AntState.Storing, AntState.Unloading]).toContain(ant.state);
    }
  });

  it('is fully deterministic for a seed', () => {
    const a = new Simulation(99);
    const b = new Simulation(99);
    for (let tick = 0; tick < 3000; tick++) {
      a.step();
      b.step();
    }
    expect(a.stores.total).toBe(b.stores.total);
    expect(a.colony.stats).toEqual(b.colony.stats);
    expect(a.colony.brood.length).toBe(b.colony.brood.length);
    expect(a.food.total).toBe(b.food.total);
    expect(a.colony.ants.map((ant) => [ant.x, ant.y, ant.state])).toEqual(
      b.colony.ants.map((ant) => [ant.x, ant.y, ant.state]),
    );
  });
});
