import {
  DAWN_END,
  DAWN_START,
  DRY_SPELL_MAX,
  DRY_SPELL_MIN,
  DUSK_END,
  DUSK_START,
  NIGHT_BELOW,
  RAIN_MAX_TICKS,
  RAIN_MIN_TICKS,
  RAIN_RAMP_TICKS,
} from './params';
import type { Rng } from './rng';

/** How light it is at a time of day (0 is midnight, 0.5 is noon): 0 in the dead of night, 1 in full daylight. */
export function daylight(timeOfDay: number): number {
  const hour = timeOfDay * 24;
  if (hour < DAWN_START || hour >= DUSK_END) return 0;
  if (hour < DAWN_END) return ease((hour - DAWN_START) / (DAWN_END - DAWN_START));
  if (hour < DUSK_START) return 1;
  return 1 - ease((hour - DUSK_START) / (DUSK_END - DUSK_START));
}

function ease(t: number): number {
  return t * t * (3 - 2 * t);
}

/** Light and weather on the surface. */
export class Environment {
  /** 0 in the dead of night, 1 in full daylight. */
  light = 1;
  /** True from the first drop to the last. Ants take shelter for as long as this is set. */
  raining = false;
  /** How hard it is coming down, 0..1. Builds up and tails off around a shower. */
  rain = 0;
  /** Showers so far, counting one in progress. */
  showers = 0;
  /** The tick the weather next turns on; Infinity where it never does. */
  changeAt: number;

  /** With changes off it is always a dry noon, which keeps behaviour tests free of nights and showers. */
  constructor(rng: Rng | null) {
    this.changeAt = rng ? Math.round(rng.range(DRY_SPELL_MIN, DRY_SPELL_MAX) * 0.7) : Infinity;
  }

  get night(): boolean {
    return this.light < NIGHT_BELOW;
  }

  /** True when the surface is no place for an ant: after dark, or in the rain. */
  get shelter(): boolean {
    return this.raining || this.night;
  }

  /** Advances one tick. Returns true on the tick a shower ends. */
  update(tick: number, timeOfDay: number, rng: Rng): boolean {
    this.light = daylight(timeOfDay);

    let ended = false;
    if (tick >= this.changeAt) {
      if (this.raining) {
        this.stopRain(tick, rng);
        ended = true;
      } else {
        this.startRain(tick, Math.round(rng.range(RAIN_MIN_TICKS, RAIN_MAX_TICKS)));
      }
    }

    const step = 1 / RAIN_RAMP_TICKS;
    this.rain = this.raining ? Math.min(1, this.rain + step) : Math.max(0, this.rain - step);
    return ended;
  }

  /** Starts a shower now that lasts the given number of ticks. */
  startRain(tick: number, duration: number): void {
    if (!this.raining) this.showers++;
    this.raining = true;
    this.changeAt = tick + duration;
  }

  /** Ends the shower now. The next one comes after a dry spell of the usual length. */
  stopRain(tick: number, rng: Rng): void {
    this.raining = false;
    this.changeAt = tick + Math.round(rng.range(DRY_SPELL_MIN, DRY_SPELL_MAX));
  }
}
