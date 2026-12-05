import { Cell, Layer, type World } from './world';

const MAX_PER_CELL = 255;

/** Food lying on the surface, in units per cell. One unit is one ant-load. */
export class FoodMap {
  readonly width: number;
  readonly height: number;
  readonly amounts: Uint8Array;
  /** Units currently on the map. */
  total = 0;
  /** Bumped whenever a cell gains its first unit or loses its last, i.e. when the set of cells holding food changes. */
  occupancy = 0;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.amounts = new Uint8Array(width * height);
  }

  at(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return 0;
    return this.amounts[y * this.width + x];
  }

  /** Adds units to a cell (up to the per-cell cap) and returns how many were added. */
  add(x: number, y: number, units: number): number {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return 0;
    const i = y * this.width + x;
    const added = Math.min(units, MAX_PER_CELL - this.amounts[i]);
    if (added > 0 && this.amounts[i] === 0) this.occupancy++;
    this.amounts[i] += added;
    this.total += added;
    return added;
  }

  /** Removes whatever lies on a cell and returns how many units that was. */
  clear(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return 0;
    const i = y * this.width + x;
    const removed = this.amounts[i];
    if (removed === 0) return 0;
    this.amounts[i] = 0;
    this.total -= removed;
    this.occupancy++;
    return removed;
  }

  /** Replaces the whole map, e.g. with one read from a save. */
  load(amounts: ArrayLike<number>): void {
    this.amounts.set(amounts);
    let total = 0;
    for (let i = 0; i < this.amounts.length; i++) total += this.amounts[i];
    this.total = total;
    this.occupancy++;
  }

  /** True if (x, y) or one of its eight neighbours holds food. */
  near(x: number, y: number): boolean {
    return this.findNear(x, y) >= 0;
  }

  /** Removes one unit from (x, y) or a neighbouring cell. Returns false if there is none in reach. */
  takeNear(x: number, y: number): boolean {
    const i = this.findNear(x, y);
    if (i < 0) return false;
    this.amounts[i]--;
    this.total--;
    if (this.amounts[i] === 0) this.occupancy++;
    return true;
  }

  /** Removes one unit from every cell that holds any. */
  decay(): void {
    const amounts = this.amounts;
    for (let i = 0; i < amounts.length; i++) {
      if (amounts[i] === 0) continue;
      amounts[i]--;
      this.total--;
      if (amounts[i] === 0) this.occupancy++;
    }
  }

  private findNear(x: number, y: number): number {
    const x0 = Math.max(0, x - 1);
    const x1 = Math.min(this.width - 1, x + 1);
    const y0 = Math.max(0, y - 1);
    const y1 = Math.min(this.height - 1, y + 1);
    for (let cy = y0; cy <= y1; cy++) {
      const row = cy * this.width;
      for (let cx = x0; cx <= x1; cx++) {
        if (this.amounts[row + cx] > 0) return row + cx;
      }
    }
    return -1;
  }
}

/**
 * Drops a round pile of food on the surface, skipping cells ants cannot stand on
 * and the nest entrance itself. Returns the number of units placed.
 */
export function placePile(
  world: World,
  food: FoodMap,
  cx: number,
  cy: number,
  radius: number,
  unitsPerCell: number,
): number {
  const reach = radius + 0.4;
  let placed = 0;
  for (let y = cy - radius; y <= cy + radius; y++) {
    for (let x = cx - radius; x <= cx + radius; x++) {
      if (Math.hypot(x - cx, y - cy) > reach) continue;
      if (!world.isWalkable(Layer.Surface, x, y)) continue;
      if (world.get(Layer.Surface, x, y) === Cell.Entrance) continue;
      placed += food.add(x, y, unitsPerCell);
    }
  }
  return placed;
}
