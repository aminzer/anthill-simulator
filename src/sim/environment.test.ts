import { describe, expect, it } from 'vitest';
import { TICKS_PER_DAY } from '../config';
import { AntState } from './ant';
import { daylight, Environment } from './environment';
import {
  DAWN_END,
  DAWN_START,
  DUSK_END,
  DUSK_START,
  RAIN_MAX_TICKS,
  RAIN_RAMP_TICKS,
  SPIDER_APPETITE,
  SPIDER_LEAVE_TICKS,
  SPIDER_MAX_STAY,
} from './params';
import { Rng } from './rng';
import { Simulation } from './simulation';
import { spawnSpider } from './spiders';
import { Layer } from './world';

const TICKS_PER_HOUR = TICKS_PER_DAY / 24;
/** Ticks from the start of a run (06:00) to one in the morning. */
const UNTIL_DEEP_NIGHT = 19 * TICKS_PER_HOUR;

function run(sim: Simulation, ticks: number): void {
  for (let i = 0; i < ticks; i++) sim.step();
}

function outside(sim: Simulation): number {
  return sim.colony.ants.filter((ant) => ant.layer === Layer.Surface).length;
}

function strength(values: Float32Array): number {
  let sum = 0;
  for (const value of values) sum += value;
  return sum;
}

describe('daylight', () => {
  it('is dark at midnight and full at noon', () => {
    expect(daylight(0)).toBe(0);
    expect(daylight(0.5)).toBe(1);
    expect(daylight((DAWN_START - 0.1) / 24)).toBe(0);
    expect(daylight((DAWN_END + 0.1) / 24)).toBe(1);
    expect(daylight((DUSK_START - 0.1) / 24)).toBe(1);
    expect(daylight((DUSK_END + 0.1) / 24)).toBe(0);
  });

  it('rises through dawn and falls through dusk without a jump', () => {
    let previous = 0;
    for (let hour = DAWN_START; hour <= DAWN_END; hour += 0.05) {
      const light = daylight(hour / 24);
      expect(light).toBeGreaterThanOrEqual(previous);
      expect(light - previous).toBeLessThan(0.1);
      previous = light;
    }
    previous = 1;
    for (let hour = DUSK_START; hour <= DUSK_END; hour += 0.05) {
      const light = daylight(hour / 24);
      expect(light).toBeLessThanOrEqual(previous);
      expect(previous - light).toBeLessThan(0.1);
      previous = light;
    }
  });
});

describe('Environment', () => {
  it('stays a dry noon when it is switched off', () => {
    const sim = new Simulation(2, { ants: 0, piles: 0, environment: false });
    run(sim, TICKS_PER_DAY);
    expect(sim.env.light).toBe(1);
    expect(sim.env.night).toBe(false);
    expect(sim.env.showers).toBe(0);
    expect(sim.env.shelter).toBe(false);
  });

  it('brings showers that build up, end, and come back', () => {
    const rng = new Rng(8);
    const env = new Environment(rng);
    let ended = 0;
    let wettest = 0;
    let longest = 0;
    let current = 0;
    for (let tick = 1; tick <= TICKS_PER_DAY * 12; tick++) {
      const before = env.rain;
      if (env.update(tick, 0.5, rng)) ended++;
      expect(Math.abs(env.rain - before)).toBeLessThanOrEqual(1 / RAIN_RAMP_TICKS + 1e-9);
      expect(env.rain).toBeGreaterThanOrEqual(0);
      expect(env.rain).toBeLessThanOrEqual(1);
      wettest = Math.max(wettest, env.rain);
      current = env.raining ? current + 1 : 0;
      longest = Math.max(longest, current);
    }
    expect(env.showers).toBeGreaterThanOrEqual(3);
    expect(ended).toBeGreaterThanOrEqual(env.showers - 1);
    expect(wettest).toBe(1);
    expect(longest).toBeLessThanOrEqual(RAIN_MAX_TICKS);
  });

  it('follows the clock of the simulation', () => {
    const sim = new Simulation(2, { ants: 0, piles: 0 });
    expect(sim.env.night).toBe(false);
    run(sim, 6 * TICKS_PER_HOUR); // noon
    expect(sim.env.light).toBe(1);
    run(sim, 13 * TICKS_PER_HOUR); // 01:00
    expect(sim.env.light).toBe(0);
    expect(sim.env.night).toBe(true);
    expect(sim.env.shelter).toBe(true);
  });
});

describe('night', () => {
  it('sends the foragers home, and lets them out again in the morning', () => {
    const sim = new Simulation(3, { predators: false });
    run(sim, 6 * TICKS_PER_HOUR);
    const atNoon = outside(sim);
    expect(atNoon).toBeGreaterThan(20);

    run(sim, UNTIL_DEEP_NIGHT - 6 * TICKS_PER_HOUR);
    expect(sim.env.night).toBe(true);
    // Only the odd digger carrying soil out is still about.
    expect(outside(sim)).toBeLessThan(atNoon * 0.25);
    expect(sim.colony.census[AntState.Searching]).toBe(0);

    run(sim, 9 * TICKS_PER_HOUR); // 10:00
    expect(sim.env.night).toBe(false);
    expect(outside(sim)).toBeGreaterThan(20);
  });

  it('halves what a resting ant burns', () => {
    const sim = new Simulation(3, { predators: false });
    run(sim, UNTIL_DEEP_NIGHT);
    const sleeper = sim.colony.ants.find((ant) => ant.state === AntState.Resting && ant.timer > 110);
    expect(sleeper).toBeDefined();
    const before = sleeper!.energy;
    run(sim, 100);
    expect(sleeper!.state).toBe(AntState.Resting);
    expect(before - sleeper!.energy).toBe(50);
  });
});

describe('rain', () => {
  it('drives the ants indoors and washes the trails away', () => {
    const sim = new Simulation(3, { predators: false });
    run(sim, 6 * TICKS_PER_HOUR);
    const antsBefore = outside(sim);
    const trailBefore = strength(sim.toFood.values) + strength(sim.toHome.values);
    expect(antsBefore).toBeGreaterThan(20);
    expect(trailBefore).toBeGreaterThan(10);

    sim.env.startRain(sim.tick, 5000);
    run(sim, 900);
    expect(sim.env.raining).toBe(true);
    expect(sim.env.rain).toBe(1);
    expect(outside(sim)).toBeLessThan(antsBefore * 0.25);
    expect(strength(sim.toFood.values) + strength(sim.toHome.values)).toBeLessThan(trailBefore * 0.02);
  });

  it('leaves something to eat behind when it stops', () => {
    const sim = new Simulation(3, { ants: 0, predators: false });
    sim.env.startRain(sim.tick, 300);
    run(sim, 299);
    const before = sim.food.total;
    expect(sim.env.raining).toBe(true);
    run(sim, 2);
    expect(sim.env.raining).toBe(false);
    expect(sim.food.total).toBeGreaterThan(before + 50);
    // The streaks tail off rather than stopping dead.
    expect(sim.env.rain).toBeGreaterThan(0.9);
    run(sim, RAIN_RAMP_TICKS + 1);
    expect(sim.env.rain).toBe(0);
  });
});

describe('spiders', () => {
  const STEADY = { lifecycle: false, environment: false } as const;

  it('never turn up when predators are off', () => {
    const sim = new Simulation(5, { ...STEADY, predators: false });
    for (let tick = 0; tick < TICKS_PER_DAY * 1.5; tick++) {
      sim.step();
      expect(sim.spiders).toHaveLength(0);
    }
    expect(sim.colony.stats.killed).toBe(0);
  });

  it('turn up on their own once the colony has had half a day', () => {
    const sim = new Simulation(5, STEADY);
    let seen = false;
    for (let tick = 0; tick < TICKS_PER_DAY * 4 && !seen; tick++) {
      sim.step();
      seen = sim.spiders.length > 0;
    }
    expect(seen).toBe(true);
    expect(sim.tick).toBeGreaterThanOrEqual(TICKS_PER_DAY / 2);
    expect(sim.spiders).toHaveLength(1);
  });

  it('are swarmed and killed next to a busy nest, and what is left becomes food', () => {
    const sim = new Simulation(5, { ...STEADY, ants: 240 });
    run(sim, 1500);
    const ants = sim.colony.ants.length;
    const entrance = sim.world.entrances[0];
    const spider = spawnSpider(sim, entrance.x + 3.5, entrance.y + 0.5)!;
    const foodBefore = sim.food.total;

    let fighters = 0;
    for (let tick = 0; tick < 3000 && spider.alive; tick++) {
      sim.step();
      fighters = Math.max(fighters, sim.colony.census[AntState.Fighting]);
    }

    const stats = sim.colony.stats;
    expect(spider.alive).toBe(false);
    expect(stats.spidersKilled).toBe(1);
    expect(fighters).toBeGreaterThan(2);
    expect(sim.spiders).toHaveLength(0);
    expect(sim.colony.ants.length).toBe(ants - stats.killed);
    expect(sim.food.total).toBeGreaterThan(foodBefore - 100);

    // With the spider gone nobody is left fighting thin air.
    run(sim, 3);
    expect(sim.colony.ants.some((ant) => ant.state === AntState.Fighting)).toBe(false);
    expect(sim.colony.ants.every((ant) => ant.foe === null)).toBe(true);
  });

  it('catch ants that walk within reach', () => {
    const sim = new Simulation(5, STEADY);
    run(sim, 1500);
    const ants = sim.colony.ants.length;
    const entrance = sim.world.entrances[0];
    const spider = spawnSpider(sim, entrance.x + 3.5, entrance.y + 0.5)!;
    for (let tick = 0; tick < 4000 && spider.alive; tick++) sim.step();

    const stats = sim.colony.stats;
    expect(stats.killed).toBeGreaterThan(0);
    expect(stats.killed).toBe(spider.eaten);
    expect(spider.eaten).toBeLessThanOrEqual(SPIDER_APPETITE);
    expect(sim.colony.ants.length).toBe(ants - stats.killed);
  });

  it('wander off when they find nothing to eat', () => {
    const sim = new Simulation(5, { ...STEADY, ants: 0, piles: 0 });
    const spider = spawnSpider(sim)!;
    expect(spider).not.toBeNull();
    const startX = spider.x;
    const startY = spider.y;
    run(sim, SPIDER_MAX_STAY);
    expect(spider.alive).toBe(true);
    expect(Math.hypot(spider.x - startX, spider.y - startY)).toBeGreaterThan(5);
    expect(sim.world.isWalkable(Layer.Surface, Math.floor(spider.x), Math.floor(spider.y))).toBe(true);

    run(sim, SPIDER_LEAVE_TICKS + 5);
    expect(spider.alive).toBe(false);
    expect(sim.spiders).toHaveLength(0);
    expect(sim.colony.stats.spidersKilled).toBe(0);
  });

  it('leave once they have eaten their fill', () => {
    const sim = new Simulation(5, { ...STEADY, ants: 0, piles: 0 });
    const spider = spawnSpider(sim)!;
    spider.eaten = SPIDER_APPETITE;
    run(sim, 1);
    expect(spider.hunting).toBe(false);
    expect(spider.leaving).toBeGreaterThan(0);
  });

  it('are driven off by rain', () => {
    const sim = new Simulation(5, { lifecycle: false, ants: 0, piles: 0 });
    run(sim, 3 * TICKS_PER_HOUR);
    const spider = spawnSpider(sim)!;
    run(sim, 10);
    expect(spider.hunting).toBe(true);
    sim.env.startRain(sim.tick, 2000);
    run(sim, 2);
    expect(spider.hunting).toBe(false);
    run(sim, SPIDER_LEAVE_TICKS + 2);
    expect(sim.spiders).toHaveLength(0);
  });
});
