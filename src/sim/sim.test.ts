import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '../config';
import { parseSeed, Rng } from './rng';
import { Simulation } from './simulation';
import { FixedStepper } from './stepper';
import { Cell, CELL_INFO, Layer, type World } from './world';
import { generateWorld } from './worldgen';

const SIZE = { width: 320, height: 200 };
const SEEDS = [1, 2, 3, 42, 1337, 999_999, 4_294_967_295];

describe('Rng', () => {
  it('repeats the same sequence for the same seed', () => {
    const a = new Rng(123);
    const b = new Rng(123);
    for (let i = 0; i < 100; i++) expect(a.next()).toBe(b.next());
  });

  it('stays inside its ranges', () => {
    const rng = new Rng(7);
    for (let i = 0; i < 1000; i++) {
      const f = rng.next();
      expect(f).toBeGreaterThanOrEqual(0);
      expect(f).toBeLessThan(1);
      const n = rng.int(6);
      expect(Number.isInteger(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(6);
    }
  });

  it('parses numeric seeds as-is and hashes text', () => {
    expect(parseSeed(' 42 ')).toBe(42);
    expect(parseSeed('meadow')).toBe(parseSeed('meadow'));
    expect(parseSeed('meadow')).not.toBe(parseSeed('forest'));
  });
});

describe('generateWorld', () => {
  it('is deterministic for a seed', () => {
    const a = generateWorld({ ...SIZE, seed: 42 });
    const b = generateWorld({ ...SIZE, seed: 42 });
    expect(a.cells[Layer.Surface]).toEqual(b.cells[Layer.Surface]);
    expect(a.cells[Layer.Underground]).toEqual(b.cells[Layer.Underground]);
    expect(a.entrances).toEqual(b.entrances);
  });

  it('differs between seeds', () => {
    const a = generateWorld({ ...SIZE, seed: 1 });
    const b = generateWorld({ ...SIZE, seed: 2 });
    expect(a.cells[Layer.Surface]).not.toEqual(b.cells[Layer.Surface]);
  });

  it.each(SEEDS)('seed %i: entrance links both layers at the same cell', (seed) => {
    const world = generateWorld({ ...SIZE, seed });
    expect(world.entrances).toHaveLength(1);
    const { x, y } = world.entrances[0];
    expect(world.get(Layer.Surface, x, y)).toBe(Cell.Entrance);
    expect(world.get(Layer.Underground, x, y)).toBe(Cell.Entrance);
  });

  it.each(SEEDS)('seed %i: the founding chamber is reachable from the entrance', (seed) => {
    const world = generateWorld({ ...SIZE, seed });
    const reached = flood(world, Layer.Underground, world.entrances[0].x, world.entrances[0].y);
    const chamberCells = count(world, Layer.Underground, Cell.Chamber);
    expect(chamberCells).toBeGreaterThan(20);
    expect(reached.chambers).toBe(chamberCells);
  });

  it.each(SEEDS)('seed %i: ants leaving the nest have open ground to explore', (seed) => {
    const world = generateWorld({ ...SIZE, seed });
    const reached = flood(world, Layer.Surface, world.entrances[0].x, world.entrances[0].y);
    // At least 40% of the whole map is walkable and connected to the nest.
    expect(reached.total / (SIZE.width * SIZE.height)).toBeGreaterThan(0.4);
  });

  it.each(SEEDS)('seed %i: each layer only holds its own cell types', (seed) => {
    const world = generateWorld({ ...SIZE, seed });
    const surface = new Set(world.cells[Layer.Surface]);
    const underground = new Set(world.cells[Layer.Underground]);
    for (const cell of [Cell.Soil, Cell.Tunnel, Cell.Chamber]) expect(surface.has(cell)).toBe(false);
    for (const cell of [Cell.Grass, Cell.Dirt, Cell.Sand, Cell.Water]) expect(underground.has(cell)).toBe(false);
  });
});

describe('World', () => {
  it('treats everything outside the map as rock', () => {
    const world = generateWorld({ ...SIZE, seed: 1 });
    expect(world.get(Layer.Surface, -1, 0)).toBe(Cell.Rock);
    expect(world.isWalkable(Layer.Surface, SIZE.width, 0)).toBe(false);
  });

  it('bumps the layer revision only when a cell actually changes', () => {
    const world = generateWorld({ ...SIZE, seed: 1 });
    const before = world.revision[Layer.Underground];
    const surfaceBefore = world.revision[Layer.Surface];
    world.set(Layer.Underground, 0, 0, world.get(Layer.Underground, 0, 0));
    expect(world.revision[Layer.Underground]).toBe(before);
    world.set(Layer.Underground, 0, 0, Cell.Tunnel);
    expect(world.revision[Layer.Underground]).toBe(before + 1);
    expect(world.revision[Layer.Surface]).toBe(surfaceBefore);
  });
});

describe('FixedStepper', () => {
  it('hands out whole steps and carries the remainder', () => {
    const stepper = new FixedStepper(10);
    expect(stepper.advance(25)).toBe(2);
    expect(stepper.alpha).toBeCloseTo(0.5);
    expect(stepper.advance(5)).toBe(1);
    expect(stepper.advance(9)).toBe(0);
    expect(stepper.advance(1)).toBe(1);
  });

  it('caps a huge backlog instead of spiralling', () => {
    const stepper = new FixedStepper(10, 5);
    expect(stepper.advance(10_000)).toBe(5);
    expect(stepper.advance(0)).toBe(0);
  });

  it('produces the same number of steps however the time is sliced', () => {
    const a = new FixedStepper(1000 / 30);
    const b = new FixedStepper(1000 / 30);
    let stepsA = 0;
    let stepsB = 0;
    for (let i = 0; i < 600; i++) stepsA += a.advance(1000 / 60);
    for (let i = 0; i < 100; i++) stepsB += b.advance(100);
    expect(Math.abs(stepsA - stepsB)).toBeLessThanOrEqual(1);
    expect(stepsB).toBe(300);
  });
});

describe('Simulation', () => {
  it('starts at 06:00 on day 1 and rolls over to day 2 at midnight', () => {
    const sim = new Simulation(1, { width: 64, height: 64, ants: 0, piles: 0, lifecycle: false, environment: false, predators: false });
    expect(sim.day).toBe(1);
    expect(sim.clock).toBe('06:00');
    for (let i = 0; i < TICKS_PER_DAY / 2; i++) sim.step();
    expect(sim.clock).toBe('18:00');
    expect(sim.day).toBe(1);
    for (let i = 0; i < TICKS_PER_DAY / 4; i++) sim.step();
    expect(sim.clock).toBe('00:00');
    expect(sim.day).toBe(2);
  });
});

function count(world: World, layer: Layer, cell: Cell): number {
  let n = 0;
  for (const c of world.cells[layer]) if (c === cell) n++;
  return n;
}

/** Walkable cells connected to (startX, startY), moving in the four cardinal directions. */
function flood(world: World, layer: Layer, startX: number, startY: number): { total: number; chambers: number } {
  const seen = new Uint8Array(world.width * world.height);
  const stack = [world.index(startX, startY)];
  seen[stack[0]] = 1;
  let total = 0;
  let chambers = 0;
  while (stack.length > 0) {
    const i = stack.pop()!;
    total++;
    if (world.cells[layer][i] === Cell.Chamber) chambers++;
    const x = i % world.width;
    const y = (i - x) / world.width;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = x + dx;
      const ny = y + dy;
      if (!world.inBounds(nx, ny)) continue;
      const j = world.index(nx, ny);
      if (seen[j] || !CELL_INFO[world.cells[layer][j] as Cell].walkable) continue;
      seen[j] = 1;
      stack.push(j);
    }
  }
  return { total, chambers };
}
