export interface Point {
  x: number;
  y: number;
}

/** The two top-down maps. An entrance cell sits at the same coordinates on both. */
export const Layer = {
  Surface: 0,
  Underground: 1,
} as const;
export type Layer = (typeof Layer)[keyof typeof Layer];

export const Cell = {
  Grass: 0,
  Dirt: 1,
  Sand: 2,
  Rock: 3,
  Water: 4,
  Soil: 5,
  Tunnel: 6,
  Chamber: 7,
  Entrance: 8,
  /** Soil carried out of the nest and dumped around the entrance. */
  Mound: 9,
} as const;
export type Cell = (typeof Cell)[keyof typeof Cell];

export interface CellInfo {
  name: string;
  /** Ants can stand on it. */
  walkable: boolean;
  /** Ants can excavate it into a tunnel. */
  diggable: boolean;
}

export const CELL_INFO: readonly CellInfo[] = [
  { name: 'Трава', walkable: true, diggable: false },
  { name: 'Голая земля', walkable: true, diggable: false },
  { name: 'Песок', walkable: true, diggable: false },
  { name: 'Камень', walkable: false, diggable: false },
  { name: 'Вода', walkable: false, diggable: false },
  { name: 'Грунт', walkable: false, diggable: true },
  { name: 'Туннель', walkable: true, diggable: false },
  { name: 'Камера', walkable: true, diggable: false },
  { name: 'Вход в гнездо', walkable: true, diggable: false },
  { name: 'Насыпь муравейника', walkable: true, diggable: false },
];

export class World {
  readonly width: number;
  readonly height: number;
  /** Cell types per layer, row-major. */
  readonly cells: readonly [Uint8Array, Uint8Array];
  /** Per-cell random byte used only to vary the colour of a cell. */
  readonly shade: readonly [Uint8Array, Uint8Array];
  /** Bumped whenever a layer's cells change, so the renderer knows to redraw it. */
  readonly revision: [number, number] = [0, 0];
  /** Bumped only when a change alters where ants can walk, so paths know to be recomputed. */
  readonly topology: [number, number] = [0, 0];
  /** Cells that link the surface to the underground. */
  readonly entrances: Point[] = [];

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    const size = width * height;
    this.cells = [new Uint8Array(size).fill(Cell.Grass), new Uint8Array(size).fill(Cell.Soil)];
    this.shade = [new Uint8Array(size), new Uint8Array(size)];
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  index(x: number, y: number): number {
    return y * this.width + x;
  }

  /** Cell at (x, y); anything outside the map reads as rock. */
  get(layer: Layer, x: number, y: number): Cell {
    if (!this.inBounds(x, y)) return Cell.Rock;
    return this.cells[layer][this.index(x, y)] as Cell;
  }

  set(layer: Layer, x: number, y: number, cell: Cell): void {
    if (!this.inBounds(x, y)) return;
    const i = this.index(x, y);
    const old = this.cells[layer][i];
    if (old === cell) return;
    this.cells[layer][i] = cell;
    this.revision[layer]++;
    if (CELL_INFO[old].walkable !== CELL_INFO[cell].walkable) this.topology[layer]++;
  }

  /** Replaces every cell of a layer at once, e.g. with ones read from a save. */
  load(layer: Layer, cells: ArrayLike<number>): void {
    this.cells[layer].set(cells);
    this.revision[layer]++;
    this.topology[layer]++;
  }

  isWalkable(layer: Layer, x: number, y: number): boolean {
    return CELL_INFO[this.get(layer, x, y)].walkable;
  }

  isDiggable(layer: Layer, x: number, y: number): boolean {
    return CELL_INFO[this.get(layer, x, y)].diggable;
  }
}
