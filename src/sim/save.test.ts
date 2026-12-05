import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '../config';
import { HISTORY_EVERY, HISTORY_MAX, History } from './history';
import { packFloats, packRuns, unpackFloats, unpackRuns } from './pack';
import { DRY_SPELL_MIN, RAIN_RAMP_TICKS } from './params';
import { loadSimulation, SAVE_FORMAT, SAVE_VERSION, SaveError, saveSimulation } from './save';
import { Simulation } from './simulation';
import { spawnSpider } from './spiders';
import { Cell, Layer } from './world';

function run(sim: Simulation, ticks: number): void {
  for (let i = 0; i < ticks; i++) sim.step();
}

/** What a save looks like after a trip through a file. */
function throughJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

describe('packing arrays', () => {
  it('run-length encodes whole numbers and gets them back', () => {
    const values = new Int16Array([5, 5, 5, -1, -1, 0, 7, 7, 7, 7]);
    const runs = packRuns(values);
    expect(runs).toEqual([5, 3, -1, 2, 0, 1, 7, 4]);
    expect(unpackRuns(runs, new Int16Array(values.length))).toEqual(values);
    expect(packRuns(new Uint8Array(0))).toEqual([]);
  });

  it('refuses runs that do not fit the array', () => {
    expect(() => unpackRuns([1, 3], new Uint8Array(4))).toThrow();
    expect(() => unpackRuns([1, 5], new Uint8Array(4))).toThrow();
    expect(() => unpackRuns([1, -4], new Uint8Array(4))).toThrow();
  });

  it('keeps only the non-zero stretches of a float array, bit for bit', () => {
    const values = new Float32Array(1000);
    values[3] = 0.1;
    values[4] = 2.5;
    values[500] = 1e-3;
    values[999] = 123.456;
    const packed = throughJson(packFloats(values));
    expect(packed.runs).toEqual([3, 2, 500, 1, 999, 1]);

    const back = new Float32Array(1000).fill(9);
    unpackFloats(packed, back);
    expect(back).toEqual(values);
    expect(unpackFloats(packFloats(new Float32Array(8)), new Float32Array(8))).toEqual(new Float32Array(8));
  });

  it('refuses float data that does not match its stretches', () => {
    const packed = packFloats(new Float32Array([0, 1, 2, 0]));
    expect(() => unpackFloats({ ...packed, runs: [1, 1] }, new Float32Array(4))).toThrow();
    expect(() => unpackFloats({ ...packed, runs: [3, 2] }, new Float32Array(4))).toThrow();
  });
});

describe('the history of a run', () => {
  it('samples the colony every half hour of the simulated day', () => {
    const sim = new Simulation(4);
    expect(sim.history.length).toBe(1);
    expect(sim.history.ticks[0]).toBe(0);
    expect(sim.history.workers[0]).toBe(sim.colony.ants.length);
    expect(sim.history.stores[0]).toBe(sim.stores.total);
    expect(sim.history.onMap[0]).toBe(sim.food.total);

    run(sim, HISTORY_EVERY * 4);
    expect(sim.history.ticks).toEqual([0, 1, 2, 3, 4].map((i) => i * HISTORY_EVERY));
    expect(sim.history.workers[4]).toBe(sim.colony.ants.length);
    expect(sim.history.brood[4]).toBe(sim.colony.brood.length);
  });

  it('thins itself out instead of growing without end', () => {
    const history = new History();
    const sample = { workers: 1, brood: 2, stores: 3, onMap: 4 };
    let tick = 0;
    for (; history.length <= HISTORY_MAX - 1; tick += HISTORY_EVERY) history.record(tick, { ...sample, workers: tick });
    expect(history.length).toBe(HISTORY_MAX);
    expect(history.every).toBe(HISTORY_EVERY);

    history.record(tick, { ...sample, workers: tick });
    expect(history.every).toBe(HISTORY_EVERY * 2);
    expect(history.length).toBe(HISTORY_MAX / 2 + 1);
    // What is left is evenly spaced and still starts at the beginning and ends at the latest sample.
    expect(history.ticks[0]).toBe(0);
    expect(history.ticks[1]).toBe(HISTORY_EVERY * 2);
    expect(history.ticks[history.length - 1]).toBe(tick);
    expect(history.workers).toEqual(history.ticks);
    expect(history.brood).toHaveLength(history.length);
    expect(history.due(HISTORY_EVERY)).toBe(false);
    expect(history.due(HISTORY_EVERY * 2)).toBe(true);
  });
});

describe('saving and loading', () => {
  it('gives back the same state', () => {
    const sim = new Simulation(7);
    run(sim, 2500);
    const saved = saveSimulation(sim);
    expect(saved.format).toBe(SAVE_FORMAT);
    expect(saved.version).toBe(SAVE_VERSION);

    const loaded = loadSimulation(throughJson(saved));
    expect(loaded.seed).toBe(sim.seed);
    expect(loaded.tick).toBe(sim.tick);
    expect(loaded.day).toBe(sim.day);
    expect(loaded.colony.ants).toHaveLength(sim.colony.ants.length);
    expect(loaded.colony.brood).toHaveLength(sim.colony.brood.length);
    expect(loaded.stores.total).toBe(sim.stores.total);
    expect(loaded.food.total).toBe(sim.food.total);
    expect(loaded.nestArea).toBe(sim.nestArea);
    expect(loaded.nest.pending).toBe(sim.nest.pending);
    expect(loaded.world.cells[Layer.Underground]).toEqual(sim.world.cells[Layer.Underground]);
    expect(loaded.toFood.values).toEqual(sim.toFood.values);
    expect(saveSimulation(loaded)).toEqual(saved);
  });

  it('carries on exactly as the saved run would have', () => {
    const original = new Simulation(11);
    // Half a day in: foragers out, tunnels being dug, eggs laid. Then some trouble.
    run(original, TICKS_PER_DAY / 2);
    const entrance = original.world.entrances[0];
    spawnSpider(original, entrance.x + 4.5, entrance.y + 0.5);
    run(original, 200);
    expect(original.startRain()).toBe(true);
    run(original, 60);
    expect(original.colony.census.some((n) => n > 0)).toBe(true);

    const resumed = loadSimulation(throughJson(saveSimulation(original)));
    // Through the rest of the day and the night, with births, deaths and more digging.
    run(original, TICKS_PER_DAY);
    run(resumed, TICKS_PER_DAY);

    expect(resumed.colony.stats).toEqual(original.colony.stats);
    expect(resumed.colony.stats.born).toBeGreaterThan(0);
    expect(saveSimulation(resumed)).toEqual(saveSimulation(original));
  });

  it('keeps a run that has no ageing, weather or spiders that way', () => {
    const sim = new Simulation(4, { lifecycle: false, environment: false, predators: false, ants: 20 });
    run(sim, 1500);
    const loaded = loadSimulation(throughJson(saveSimulation(sim)));
    expect(loaded.settings).toEqual(sim.settings);
    expect(loaded.colony.queen).toBeNull();
    expect(loaded.colony.ants.every((ant) => ant.lifespan === Infinity)).toBe(true);

    run(sim, 1500);
    run(loaded, 1500);
    expect(loaded.colony.ants).toHaveLength(20);
    expect(saveSimulation(loaded)).toEqual(saveSimulation(sim));
  });

  it('remembers boulders the user put down', () => {
    const sim = new Simulation(7);
    const entrance = sim.world.entrances[0];
    expect(sim.placeRocks(entrance.x + 8, entrance.y, 1)).toBeGreaterThan(0);
    const loaded = loadSimulation(throughJson(saveSimulation(sim)));
    expect(loaded.world.get(Layer.Surface, entrance.x + 8, entrance.y)).toBe(Cell.Rock);
    // The loaded run already knows the way round them; the original works it out on its next tick.
    expect(loaded.fields.surfaceHome[loaded.world.index(entrance.x + 8, entrance.y)]).toBe(0xffff);
    sim.step();
    loaded.step();
    expect(loaded.fields.surfaceHome).toEqual(sim.fields.surfaceHome);
  });

  it('refuses what is not a save', () => {
    expect(() => loadSimulation(null)).toThrow(SaveError);
    expect(() => loadSimulation('anthill')).toThrow(SaveError);
    expect(() => loadSimulation({ format: 'something-else' })).toThrow(SaveError);

    const saved = throughJson(saveSimulation(new Simulation(4, { ants: 5 })));
    expect(() => loadSimulation({ ...saved, version: SAVE_VERSION + 1 })).toThrow(SaveError);
    expect(() => loadSimulation({ ...saved, width: saved.width + 1 })).toThrow(SaveError);
    expect(() => loadSimulation({ ...saved, food: [0, 10] })).toThrow(SaveError);
    expect(() => loadSimulation({ ...saved, colony: { ...saved.colony, ants: [[1, 2, 3]] } })).toThrow(SaveError);
  });
});

describe("the user's tools", () => {
  it('puts boulders on open ground, but not at the door of the nest, on water or under an ant', () => {
    const sim = new Simulation(7, { ants: 0, piles: 0 });
    const { world } = sim;
    const entrance = world.entrances[0];

    // Right on the doorstep nothing changes.
    expect(sim.placeRocks(entrance.x, entrance.y, 1)).toBe(0);
    expect(world.get(Layer.Surface, entrance.x, entrance.y)).toBe(Cell.Entrance);

    // Further out the ground turns to rock, any food there is lost, and the way home is replanned.
    const x = entrance.x + 10;
    const y = entrance.y;
    sim.dropFood(x, y, 1);
    const before = sim.food.total;
    expect(before).toBeGreaterThan(0);
    expect(sim.fields.surfaceHome[world.index(x, y)]).toBe(10);
    const placed = sim.placeRocks(x, y, 1);
    expect(placed).toBeGreaterThan(0);
    expect(world.get(Layer.Surface, x, y)).toBe(Cell.Rock);
    expect(sim.food.total).toBe(0);
    sim.step();
    expect(sim.fields.surfaceHome[world.index(x, y)]).toBe(0xffff);

    // Rock stays rock; clearing it leaves bare earth ants can cross again.
    expect(sim.placeRocks(x, y, 1)).toBe(0);
    expect(sim.clearRocks(x, y, 1)).toBe(placed);
    expect(world.get(Layer.Surface, x, y)).toBe(Cell.Dirt);
    sim.step();
    expect(sim.fields.surfaceHome[world.index(x, y)]).toBe(10);
  });

  it('leaves water alone', () => {
    const sim = new Simulation(7, { ants: 0, piles: 0 });
    const { world } = sim;
    const cells = world.cells[Layer.Surface];
    const water = cells.indexOf(Cell.Water);
    expect(water).toBeGreaterThanOrEqual(0);
    const x = water % world.width;
    const y = Math.floor(water / world.width);
    sim.placeRocks(x, y, 0);
    sim.clearRocks(x, y, 0);
    expect(world.get(Layer.Surface, x, y)).toBe(Cell.Water);
  });

  it('does not drop a boulder on an ant', () => {
    const sim = new Simulation(4, { lifecycle: false, environment: false, predators: false });
    for (let i = 0; i < 4000 && !sim.colony.ants.some((ant) => ant.layer === Layer.Surface); i++) sim.step();
    const entrance = sim.world.entrances[0];
    const ant = sim.colony.ants.find(
      (a) => a.layer === Layer.Surface && Math.hypot(a.x - entrance.x, a.y - entrance.y) > 8,
    );
    if (!ant) return;
    const x = Math.floor(ant.x);
    const y = Math.floor(ant.y);
    sim.placeRocks(x, y, 1);
    expect(sim.world.isWalkable(Layer.Surface, x, y)).toBe(true);
  });

  it('starts a shower on request, once', () => {
    const sim = new Simulation(4);
    expect(sim.env.raining).toBe(false);
    expect(sim.startRain()).toBe(true);
    expect(sim.env.raining).toBe(true);
    expect(sim.startRain()).toBe(false);
    run(sim, 2000);
    expect(sim.env.raining).toBe(false);
    expect(sim.env.showers).toBe(1);

    const dry = new Simulation(4, { environment: false });
    expect(dry.startRain()).toBe(false);
  });

  it('stops a shower on request, and a dry spell follows', () => {
    const sim = new Simulation(4);
    expect(sim.stopRain()).toBe(false);

    sim.startRain();
    run(sim, RAIN_RAMP_TICKS + 1);
    expect(sim.env.rain).toBe(1);
    const foodBefore = sim.food.total;
    expect(sim.stopRain()).toBe(true);
    expect(sim.env.raining).toBe(false);
    expect(sim.env.changeAt).toBeGreaterThanOrEqual(sim.tick + DRY_SPELL_MIN);
    // A proper shower brings out food, just as one that ends by itself does.
    expect(sim.food.total).toBeGreaterThan(foodBefore);

    run(sim, RAIN_RAMP_TICKS + 1);
    expect(sim.env.rain).toBe(0);
    expect(sim.env.raining).toBe(false);
  });

  it('brings out no food when a shower is stopped as soon as it starts', () => {
    const sim = new Simulation(4);
    const foodBefore = sim.food.total;
    for (let i = 0; i < 5; i++) {
      expect(sim.startRain()).toBe(true);
      expect(sim.stopRain()).toBe(true);
    }
    expect(sim.food.total).toBe(foodBefore);
    expect(sim.env.raining).toBe(false);
  });
});
