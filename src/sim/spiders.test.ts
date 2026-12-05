import { describe, expect, it } from 'vitest';
import { AntState } from './ant';
import { uphill, UNREACHABLE } from './flowfield';
import { SPIDER_LEAVE_TICKS } from './params';
import { Simulation } from './simulation';
import { spawnSpider } from './spiders';
import { Cell, Layer } from './world';

/** No ageing and no weather, so nothing but the spider decides what happens. */
const STEADY = { lifecycle: false, environment: false, piles: 0 } as const;

describe('a spider meeting something it cannot cross', () => {
  it('walks round a wall of boulders to reach the ant behind it', () => {
    const sim = new Simulation(5, { ...STEADY, ants: 1 });
    const { world } = sim;
    const entrance = world.entrances[0];

    // A wall eleven cells long, with the ant on one side and the spider on the other.
    const wallX = entrance.x + 12;
    for (let dy = -5; dy <= 5; dy++) world.set(Layer.Surface, wallX, entrance.y + dy, Cell.Rock);
    const ant = sim.colony.ants[0];
    const antX = wallX - 2.5;
    const antY = entrance.y + 0.5;
    const spider = spawnSpider(sim, wallX + 3.5, entrance.y + 0.5)!;

    let furthestFromStart = 0;
    for (let tick = 0; tick < 500 && sim.colony.stats.killed === 0; tick++) {
      // Hold the ant still, out in the open.
      ant.place(antX, antY, Layer.Surface);
      ant.state = AntState.Searching;
      sim.step();
      furthestFromStart = Math.max(furthestFromStart, Math.abs(spider.y - (entrance.y + 0.5)));
      expect(world.isWalkable(Layer.Surface, Math.floor(spider.x), Math.floor(spider.y))).toBe(true);
    }

    expect(sim.colony.stats.killed).toBe(1);
    // It got there by going round an end of the wall, not through it.
    expect(furthestFromStart).toBeGreaterThan(5);
  });

  it('gives up on an ant it could only reach by a very long walk, and prowls instead', () => {
    const sim = new Simulation(5, { ...STEADY, ants: 1 });
    const { world } = sim;
    const entrance = world.entrances[0];

    // The ant sits inside a ring of rock; nothing leads in.
    const cx = entrance.x + 14;
    const cy = entrance.y;
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) === 2) world.set(Layer.Surface, cx + dx, cy + dy, Cell.Rock);
      }
    }
    const ant = sim.colony.ants[0];
    const spider = spawnSpider(sim, cx + 6.5, cy + 0.5)!;
    const startX = spider.x;
    const startY = spider.y;

    let travelled = 0;
    for (let tick = 0; tick < 400; tick++) {
      ant.place(cx + 0.5, cy + 0.5, Layer.Surface);
      ant.state = AntState.Searching;
      const beforeX = spider.x;
      const beforeY = spider.y;
      sim.step();
      travelled += Math.hypot(spider.x - beforeX, spider.y - beforeY);
    }

    expect(sim.colony.stats.killed).toBe(0);
    // It kept moving and went somewhere, rather than twitching against the rock.
    expect(travelled).toBeGreaterThan(20);
    expect(Math.hypot(spider.x - startX, spider.y - startY)).toBeGreaterThan(3);
  });

  it('leaves along the shore when water lies straight ahead', () => {
    const sim = new Simulation(7, { ...STEADY, ants: 0 });
    const { world } = sim;
    const { width } = world;
    const home = sim.fields.surfaceHome;
    const entrance = world.entrances[0];

    // Shore cells where walking straight away from the nest would mean walking into the water.
    const starts: number[] = [];
    for (let cell = 0; cell < home.length && starts.length < 400; cell++) {
      if (home[cell] === UNREACHABLE || home[cell] < 25 || home[cell] > 90) continue;
      const x = cell % width;
      const y = Math.floor(cell / width);
      const away = Math.atan2(y - entrance.y, x - entrance.x);
      const aheadX = Math.floor(x + 0.5 + Math.cos(away) * 1.5);
      const aheadY = Math.floor(y + 0.5 + Math.sin(away) * 1.5);
      if (world.get(Layer.Surface, aheadX, aheadY) === Cell.Water) starts.push(cell);
    }
    expect(starts.length).toBeGreaterThan(20);

    // A dozen of them, spread over the map.
    const every = Math.floor(starts.length / 12);
    const spiders = [];
    for (let i = 0; i < 12; i++) {
      const cell = starts[i * every];
      const spider = spawnSpider(sim, (cell % width) + 0.5, Math.floor(cell / width) + 0.5)!;
      spider.leaving = SPIDER_LEAVE_TICKS;
      // How far from the nest the ground lets it get from here: the top of the climb away.
      let top = cell;
      for (let next = top; next >= 0; next = uphill(world, home, top % width, Math.floor(top / width))) top = next;
      spiders.push({ spider, from: home[cell], reachable: home[top] });
    }

    for (let tick = 0; tick < 200; tick++) sim.step();

    for (const { spider, from, reachable } of spiders) {
      const x = Math.floor(spider.x);
      const y = Math.floor(spider.y);
      expect(world.isWalkable(Layer.Surface, x, y)).toBe(true);
      // Either it is well on its way from the nest, or it is milling about where there is nowhere further to go.
      const now = home[world.index(x, y)];
      expect(now, `started ${from} steps from the nest`).toBeGreaterThanOrEqual(Math.min(from + 12, reachable - 3));
    }
  });
});
