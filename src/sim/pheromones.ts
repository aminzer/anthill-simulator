/** Values below this are snapped to zero when evaporating. */
const VANISH_BELOW = 0.001;

/**
 * One scent laid on a grid. A mark never adds to what is already there; the
 * stronger value wins. Because ants mark more weakly the further they have
 * walked from the source, the field ends up rising towards that source, and
 * climbing it leads there by the quickest known route.
 */
export class PheromoneField {
  readonly width: number;
  readonly height: number;
  readonly values: Float32Array;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.values = new Float32Array(width * height);
  }

  deposit(x: number, y: number, strength: number): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    const i = y * this.width + x;
    if (strength > this.values[i]) this.values[i] = strength;
  }

  at(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return 0;
    return this.values[y * this.width + x];
  }

  /** Total scent in the 3×3 block of cells centred on (x, y). */
  sample(x: number, y: number): number {
    const x0 = Math.max(0, x - 1);
    const x1 = Math.min(this.width - 1, x + 1);
    const y0 = Math.max(0, y - 1);
    const y1 = Math.min(this.height - 1, y + 1);
    let sum = 0;
    for (let cy = y0; cy <= y1; cy++) {
      const row = cy * this.width;
      for (let cx = x0; cx <= x1; cx++) sum += this.values[row + cx];
    }
    return sum;
  }

  /** Multiplies every value by factor (0..1). */
  evaporate(factor: number): void {
    const values = this.values;
    for (let i = 0; i < values.length; i++) {
      const v = values[i];
      if (v !== 0) values[i] = v * factor < VANISH_BELOW ? 0 : v * factor;
    }
  }
}

/** Per-call evaporation factor that gives the requested half-life. */
export function evaporationFactor(ticksPerCall: number, halfLifeTicks: number): number {
  return 0.5 ** (ticksPerCall / halfLifeTicks);
}
