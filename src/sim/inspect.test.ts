import { describe, expect, it } from 'vitest';
import { AntState, Fate } from './ant';
import { Brood } from './colony';
import { describeMovement, pick, stillThere } from './inspect';
import { removeAnt } from './lifecycle';
import { SENSE_DISTANCE } from './params';
import { Simulation } from './simulation';
import { spawnSpider } from './spiders';
import { Layer } from './world';

/** Only foraging and digging: nobody is born, dies, or is chased indoors. */
const STEADY = { lifecycle: false, environment: false, predators: false } as const;

/** Steps until some ant is in the state, and returns it; fails the test if none ever is. */
function firstIn(sim: Simulation, state: AntState, limit = 6000) {
  for (let i = 0; i < limit; i++) {
    const found = sim.colony.ants.find((ant) => ant.state === state);
    if (found) return found;
    sim.step();
  }
  throw new Error(`no ant reached state ${state}`);
}

describe('picking a creature on the map', () => {
  it('finds the ant under the pointer, on the layer in view only', () => {
    const sim = new Simulation(4, { ...STEADY, ants: 1 });
    const ant = sim.colony.ants[0];
    expect(ant.layer).toBe(Layer.Underground);

    const picked = pick(sim, Layer.Underground, ant.x, ant.y, 0.5);
    expect(picked).toEqual({ kind: 'ant', ant });
    expect(pick(sim, Layer.Surface, ant.x, ant.y, 0.5)).toBeNull();
  });

  it('takes the nearest ant within reach and nothing beyond it', () => {
    const sim = new Simulation(4, { ...STEADY, ants: 2 });
    const [near, far] = sim.colony.ants;
    near.x = 50.5;
    near.y = 50.5;
    far.x = 53.5;
    far.y = 50.5;

    expect(pick(sim, Layer.Underground, 51, 50.5, 5)).toEqual({ kind: 'ant', ant: near });
    expect(pick(sim, Layer.Underground, 53, 50.5, 5)).toEqual({ kind: 'ant', ant: far });
    expect(pick(sim, Layer.Underground, 60, 50.5, 2)).toBeNull();
  });

  it('prefers the queen to the workers crowding round her', () => {
    const sim = new Simulation(4, { environment: false, predators: false });
    const queen = sim.colony.queen!;
    const ant = sim.colony.ants[0];
    ant.x = queen.x + 0.3;
    ant.y = queen.y;

    expect(pick(sim, Layer.Underground, queen.x, queen.y, 1)).toEqual({ kind: 'queen', queen });
    expect(pick(sim, Layer.Surface, queen.x, queen.y, 1)).toBeNull();
  });

  it('finds an egg where no ant is standing', () => {
    const sim = new Simulation(4, { environment: false, predators: false, ants: 0 });
    const egg = new Brood(20.5, 20.5);
    sim.colony.brood.push(egg);

    expect(pick(sim, Layer.Underground, 20.6, 20.4, 1)).toEqual({ kind: 'brood', brood: egg });
    expect(pick(sim, Layer.Surface, 20.6, 20.4, 1)).toBeNull();
  });

  it('finds a spider on the surface', () => {
    const sim = new Simulation(5, { ...STEADY, ants: 0, piles: 0 });
    const spider = spawnSpider(sim)!;

    expect(pick(sim, Layer.Surface, spider.x + 1, spider.y, 0.5)).toEqual({ kind: 'spider', spider });
    expect(pick(sim, Layer.Underground, spider.x, spider.y, 0.5)).toBeNull();
  });
});

describe('a selection', () => {
  it('lasts as long as the creature does', () => {
    const sim = new Simulation(4, { environment: false, predators: false });
    const ant = sim.colony.ants[0];
    expect(stillThere({ kind: 'ant', ant })).toBe(true);
    removeAnt(sim, 0, Fate.OldAge);
    expect(ant.fate).toBe(Fate.OldAge);
    expect(stillThere({ kind: 'ant', ant })).toBe(false);

    const egg = new Brood(20.5, 20.5);
    expect(stillThere({ kind: 'brood', brood: egg })).toBe(true);
    egg.alive = false;
    expect(stillThere({ kind: 'brood', brood: egg })).toBe(false);

    const spider = spawnSpider(sim, 30.5, 30.5)!;
    expect(stillThere({ kind: 'spider', spider })).toBe(true);
    spider.alive = false;
    expect(stillThere({ kind: 'spider', spider })).toBe(false);
  });
});

describe('how an ant finds its way', () => {
  it('is nothing to speak of while it rests', () => {
    const sim = new Simulation(4, STEADY);
    const ant = sim.colony.ants.find((a) => a.state === AntState.Resting)!;
    expect(describeMovement(ant, sim)).toEqual({ kind: 'idle' });
  });

  it('is the shortest route to an entrance for an ant leaving the nest', () => {
    const sim = new Simulation(4, STEADY);
    const ant = firstIn(sim, AntState.Leaving);
    const movement = describeMovement(ant, sim);
    if (movement.kind !== 'route') throw new Error(`expected a route, got ${movement.kind}`);

    const { world } = sim;
    const field = sim.fields.toEntrance;
    let cell = world.index(Math.floor(ant.x), Math.floor(ant.y));
    // Steps may cut corners, so there are never more of them than the field counts.
    expect(movement.cells.length).toBeGreaterThan(0);
    expect(movement.cells.length).toBeLessThanOrEqual(field[cell]);
    for (const next of movement.cells) {
      // Every step is to a neighbouring cell, one nearer the way out.
      const dx = Math.abs((next % world.width) - (cell % world.width));
      const dy = Math.abs(Math.floor(next / world.width) - Math.floor(cell / world.width));
      expect(Math.max(dx, dy)).toBe(1);
      expect(field[next]).toBeLessThan(field[cell]);
      cell = next;
    }
    expect(field[cell]).toBe(0);
  });

  it('is three scent sensors ahead of an ant searching for food', () => {
    const sim = new Simulation(4, STEADY);
    const ant = firstIn(sim, AntState.Searching);
    const movement = describeMovement(ant, sim);
    if (movement.kind !== 'sensors') throw new Error(`expected sensors, got ${movement.kind}`);

    expect(movement.scent).toBe('food');
    expect(movement.readings).toHaveLength(3);
    for (const reading of movement.readings) {
      expect(Math.hypot(reading.x - ant.x, reading.y - ant.y)).toBeCloseTo(SENSE_DISTANCE, 6);
      expect(reading.scent).toBeGreaterThanOrEqual(0);
    }
    // The middle sensor looks straight down the ant's heading.
    const ahead = movement.readings[1];
    expect(Math.atan2(ahead.y - ant.y, ahead.x - ant.x)).toBeCloseTo(Math.atan2(Math.sin(ant.heading), Math.cos(ant.heading)), 6);
    expect([0, 1, 2]).toContain(movement.chosen);
  });

  it('turns towards the sensor with the stronger scent, and keeps straight when none is stronger', () => {
    const sim = new Simulation(4, STEADY);
    const ant = firstIn(sim, AntState.Searching);
    // Stand the ant on open ground with nothing to smell, well away from food and from the others.
    sim.toFood.values.fill(0);
    sim.food.amounts.fill(0);
    const entrance = sim.world.entrances[0];
    ant.x = entrance.x + 0.5;
    ant.y = entrance.y + 0.5;

    const blank = describeMovement(ant, sim);
    if (blank.kind !== 'sensors') throw new Error(`expected sensors, got ${blank.kind}`);
    const open = blank.readings.every((reading) => !reading.blocked);
    if (open) expect(blank.chosen).toBe(1);

    // Scent under the right-hand sensor only.
    const right = blank.readings[2];
    if (!right.blocked) {
      sim.toFood.values[sim.world.index(Math.floor(right.x), Math.floor(right.y))] = 5;
      const scented = describeMovement(ant, sim);
      if (scented.kind !== 'sensors') throw new Error(`expected sensors, got ${scented.kind}`);
      expect(scented.readings[2].scent).toBeGreaterThan(0);
      if (scented.readings[0].scent < scented.readings[2].scent && scented.readings[1].scent < scented.readings[2].scent) {
        expect(scented.chosen).toBe(2);
      }
    }
  });

  it('is a route home once a returning ant is close to the nest', () => {
    const sim = new Simulation(4, STEADY);
    const ant = firstIn(sim, AntState.Returning, 12000);
    const entrance = sim.world.entrances[0];
    ant.x = entrance.x + 2.5;
    ant.y = entrance.y + 0.5;
    const movement = describeMovement(ant, sim);
    expect(movement.kind).toBe('route');
  });
});
