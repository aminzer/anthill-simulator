import { TICKS_PER_DAY } from '../config';

/** Ticks between samples to begin with: half an hour of the simulated day. */
export const HISTORY_EVERY = TICKS_PER_DAY / 48;
/** Samples kept. When the record outgrows this it is thinned to half, and sampling slows to match. */
export const HISTORY_MAX = 1024;

/** The colony's vital numbers at one moment. */
export interface Sample {
  workers: number;
  /** Eggs, larvae and pupae together. */
  brood: number;
  /** Food in the nest's chambers. */
  stores: number;
  /** Food lying on the surface. */
  onMap: number;
}

export type SeriesName = keyof Sample;
export const SERIES: readonly SeriesName[] = ['workers', 'brood', 'stores', 'onMap'];

/** What a History is saved as. */
export interface HistoryData extends Record<SeriesName, number[]> {
  every: number;
  ticks: number[];
}

/**
 * A record of the colony over the whole run, for the charts. It never grows
 * past HISTORY_MAX samples: a long run is simply recorded more coarsely.
 */
export class History {
  /** Ticks between samples. Doubles each time the record is thinned. */
  every = HISTORY_EVERY;
  /** When each sample was taken. */
  readonly ticks: number[] = [];
  readonly workers: number[] = [];
  readonly brood: number[] = [];
  readonly stores: number[] = [];
  readonly onMap: number[] = [];

  get length(): number {
    return this.ticks.length;
  }

  /** True on the ticks a sample is due. */
  due(tick: number): boolean {
    return tick % this.every === 0;
  }

  record(tick: number, sample: Sample): void {
    this.ticks.push(tick);
    for (const name of SERIES) this[name].push(sample[name]);
    if (this.ticks.length > HISTORY_MAX) this.thin();
  }

  /** Keeps every other sample, so the record covers the same time at half the detail. */
  private thin(): void {
    this.every *= 2;
    const every = this.every;
    const keep = this.ticks.map((tick) => tick % every === 0);
    const filter = (values: number[]): void => {
      let kept = 0;
      for (let i = 0; i < values.length; i++) if (keep[i]) values[kept++] = values[i];
      values.length = kept;
    };
    for (const name of SERIES) filter(this[name]);
    filter(this.ticks);
  }

  snapshot(): HistoryData {
    return {
      every: this.every,
      ticks: [...this.ticks],
      workers: [...this.workers],
      brood: [...this.brood],
      stores: [...this.stores],
      onMap: [...this.onMap],
    };
  }

  restore(data: HistoryData): void {
    const length = data.ticks.length;
    for (const name of SERIES) if (data[name].length !== length) throw new Error('history series differ in length');
    this.every = data.every;
    replace(this.ticks, data.ticks);
    for (const name of SERIES) replace(this[name], data[name]);
  }
}

function replace(target: number[], source: readonly number[]): void {
  target.length = 0;
  for (const value of source) target.push(value);
}
