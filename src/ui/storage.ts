import type { SaveData } from '../sim/save';

/** The list of saves: what is known about each without reading all of it. */
const INDEX = 'anthill-saves';
/** Each save sits under its own key, so that listing them does not mean parsing them. */
const ENTRY = 'anthill-save:';
/** Where the one and only save of earlier versions was kept. */
const LEGACY = 'anthill-save';
const LEGACY_INFO = 'anthill-save-info';

/** One save kept in the browser, as the list of saves describes it. */
export interface SavedWorld {
  id: string;
  seed: number;
  /** The moment of the run that was saved. */
  tick: number;
  workers: number;
  /** When it was saved, in milliseconds of real time. */
  savedAt: number;
}

/** The part of the browser's storage this needs; a Map does for tests. */
export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

/** The saves kept in the browser: any number of them, each on its own. */
export class SaveShelf {
  private readonly store: KeyValueStore;
  private readonly now: () => number;

  constructor(store: KeyValueStore, now: () => number = Date.now) {
    this.store = store;
    this.now = now;
    this.adoptLegacy();
  }

  /** Every save, newest first. */
  list(): SavedWorld[] {
    try {
      const parsed: unknown = JSON.parse(this.store.getItem(INDEX) ?? '[]');
      return Array.isArray(parsed) ? parsed.filter(isSavedWorld) : [];
    } catch {
      return [];
    }
  }

  /** Keeps a save as a new entry. Throws if the browser has no room for it; nothing is left behind then. */
  add(data: SaveData): SavedWorld {
    return this.addText(JSON.stringify(data), data.seed, data.tick, data.colony.ants.length);
  }

  /** A save exactly as it is stored, or null if there is no such save. */
  text(id: string): string | null {
    try {
      return this.store.getItem(ENTRY + id);
    } catch {
      return null;
    }
  }

  /** A save parsed but unchecked, or null if it is missing or unreadable. */
  read(id: string): unknown {
    const text = this.text(id);
    if (text === null) return null;
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return null;
    }
  }

  remove(id: string): void {
    this.store.removeItem(ENTRY + id);
    this.writeIndex(this.list().filter((entry) => entry.id !== id));
  }

  private addText(text: string, seed: number, tick: number, workers: number): SavedWorld {
    const entries = this.list();
    const savedAt = this.now();
    let id = savedAt.toString(36);
    for (let n = 2; entries.some((entry) => entry.id === id); n++) id = `${savedAt.toString(36)}-${n}`;

    const saved: SavedWorld = { id, seed, tick, workers, savedAt };
    this.store.setItem(ENTRY + id, text);
    try {
      this.writeIndex([saved, ...entries]);
    } catch (error) {
      this.store.removeItem(ENTRY + id);
      throw error;
    }
    return saved;
  }

  private writeIndex(entries: SavedWorld[]): void {
    this.store.setItem(INDEX, JSON.stringify(entries));
  }

  /** Moves the single save of earlier versions into the list, so that it is not lost. */
  private adoptLegacy(): void {
    let text: string | null;
    try {
      text = this.store.getItem(LEGACY);
    } catch {
      return;
    }
    if (text === null) return;

    // Out of the way first: there may not be room for two copies of it at once.
    this.store.removeItem(LEGACY);
    this.store.removeItem(LEGACY_INFO);
    try {
      const data = JSON.parse(text) as Partial<SaveData>;
      if (typeof data.seed !== 'number' || typeof data.tick !== 'number') return;
      this.addText(text, data.seed, data.tick, data.colony?.ants?.length ?? 0);
    } catch {
      // Not a save we can read, or no room to keep it: nothing more to do.
    }
  }
}

function isSavedWorld(value: unknown): value is SavedWorld {
  if (typeof value !== 'object' || value === null) return false;
  const entry = value as Record<string, unknown>;
  return (
    typeof entry.id === 'string' &&
    typeof entry.seed === 'number' &&
    typeof entry.tick === 'number' &&
    typeof entry.workers === 'number' &&
    typeof entry.savedAt === 'number'
  );
}

/** Storage that lasts only as long as the page; what a browser that refuses real storage gets. */
export function memoryStore(): KeyValueStore {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
}

/** The browser's own storage, or a stand-in where the browser will not allow it. */
export function browserStore(): KeyValueStore {
  try {
    const store = window.localStorage;
    store.getItem(INDEX);
    return store;
  } catch {
    return memoryStore();
  }
}

/** Hands text to the user as a file to keep. */
export function download(text: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  // Give the browser a moment to start the download before the address stops working.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** The contents of a file the user picked, parsed but unchecked. Throws if it is not JSON. */
export async function readFile(file: File): Promise<unknown> {
  return JSON.parse(await file.text()) as unknown;
}
