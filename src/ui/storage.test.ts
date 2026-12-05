import { describe, expect, it } from 'vitest';
import { loadSimulation, saveSimulation } from '../sim/save';
import { Simulation } from '../sim/simulation';
import { memoryStore, SaveShelf, type KeyValueStore } from './storage';

function world(seed: number, ticks = 0): Simulation {
  const sim = new Simulation(seed, { width: 96, height: 64, ants: 12 });
  for (let i = 0; i < ticks; i++) sim.step();
  return sim;
}

/** A clock that moves on a second every time it is read. */
function clock(): () => number {
  let now = 1_700_000_000_000;
  return () => (now += 1000);
}

/** Storage that refuses anything that would take it past a number of characters, as a full browser does. */
function cramped(limit: number): KeyValueStore & { used(): number } {
  const items = new Map<string, string>();
  const used = (): number => [...items.values()].reduce((sum, value) => sum + value.length, 0);
  return {
    used,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      if (used() - (items.get(key)?.length ?? 0) + value.length > limit) throw new Error('QuotaExceededError');
      items.set(key, value);
    },
    removeItem: (key) => void items.delete(key),
  };
}

describe('saves kept in the browser', () => {
  it('starts with none', () => {
    expect(new SaveShelf(memoryStore()).list()).toEqual([]);
  });

  it('keeps each save on its own, newest first', () => {
    const shelf = new SaveShelf(memoryStore(), clock());
    const first = shelf.add(saveSimulation(world(3, 40)));
    const second = shelf.add(saveSimulation(world(8)));

    expect(shelf.list().map((entry) => entry.id)).toEqual([second.id, first.id]);
    expect(first).toMatchObject({ seed: 3, tick: 40, workers: 12 });
    expect(second).toMatchObject({ seed: 8, tick: 0 });
    expect(second.savedAt).toBeGreaterThan(first.savedAt);

    const loaded = loadSimulation(shelf.read(first.id));
    expect(loaded.seed).toBe(3);
    expect(loaded.tick).toBe(40);
  });

  it('gives saves made in the same instant different names', () => {
    const shelf = new SaveShelf(memoryStore(), () => 5000);
    const ids = [1, 2, 3].map((seed) => shelf.add(saveSimulation(world(seed))).id);
    expect(new Set(ids).size).toBe(3);
    expect(shelf.list()).toHaveLength(3);
  });

  it('hands a save back as the very text it stored', () => {
    const shelf = new SaveShelf(memoryStore(), clock());
    const data = saveSimulation(world(5, 10));
    const saved = shelf.add(data);
    expect(shelf.text(saved.id)).toBe(JSON.stringify(data));
    expect(shelf.text('no-such-save')).toBeNull();
    expect(shelf.read('no-such-save')).toBeNull();
  });

  it('removes one save and leaves the others', () => {
    const shelf = new SaveShelf(memoryStore(), clock());
    const first = shelf.add(saveSimulation(world(3)));
    const second = shelf.add(saveSimulation(world(8)));
    shelf.remove(first.id);

    expect(shelf.list().map((entry) => entry.id)).toEqual([second.id]);
    expect(shelf.text(first.id)).toBeNull();
    expect(shelf.text(second.id)).not.toBeNull();
  });

  it('is still there the next time the page opens', () => {
    const store = memoryStore();
    const saved = new SaveShelf(store, clock()).add(saveSimulation(world(3)));
    expect(new SaveShelf(store).list()).toEqual([saved]);
  });

  it('leaves nothing behind when the browser has no room', () => {
    const size = JSON.stringify(saveSimulation(world(3))).length;
    const store = cramped(size * 2 + 400);
    const shelf = new SaveShelf(store, clock());
    shelf.add(saveSimulation(world(3)));
    shelf.add(saveSimulation(world(3)));
    const usedBefore = store.used();

    expect(() => shelf.add(saveSimulation(world(3)))).toThrow();
    expect(shelf.list()).toHaveLength(2);
    expect(store.used()).toBe(usedBefore);
  });

  it('takes over the single save an earlier version kept', () => {
    const store = memoryStore();
    const data = saveSimulation(world(21, 30));
    store.setItem('anthill-save', JSON.stringify(data));
    store.setItem('anthill-save-info', JSON.stringify({ seed: 21, tick: 30 }));

    const shelf = new SaveShelf(store, clock());
    const entries = shelf.list();
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({ seed: 21, tick: 30, workers: 12 });
    expect(loadSimulation(shelf.read(entries[0].id)).tick).toBe(30);
    expect(store.getItem('anthill-save')).toBeNull();
    expect(store.getItem('anthill-save-info')).toBeNull();

    // And only once.
    expect(new SaveShelf(store, clock()).list()).toHaveLength(1);
  });

  it('shrugs off a list it cannot read', () => {
    const store = memoryStore();
    store.setItem('anthill-saves', '{not json');
    const shelf = new SaveShelf(store, clock());
    expect(shelf.list()).toEqual([]);
    shelf.add(saveSimulation(world(3)));
    expect(shelf.list()).toHaveLength(1);

    store.setItem('anthill-saves', JSON.stringify([{ id: 7 }, null, 'x']));
    expect(shelf.list()).toEqual([]);
  });
});
