import { distanceField, UNREACHABLE } from './flowfield';
import { packRuns, unpackRuns } from './pack';
import type { Rng } from './rng';
import { Cell, CELL_INFO, Layer, type World } from './world';

export interface Chamber {
  id: number;
  cells: number[];
  /** Cells of this chamber still to be dug. Zero means it is finished and in use. */
  remaining: number;
  /** Underground: steps to the nearest cell of this chamber. Only kept up to date once finished. */
  field: Uint16Array;
}

/** What a Nest is saved as. The per-cell arrays are run-length encoded. */
export interface NestData {
  planned: number[];
  claimed: number[];
  chamberOf: number[];
  chambers: { cells: number[]; remaining: number }[];
  open: number[];
  pending: number[];
}

/** Planned cells keep this far from the edge of the map. */
const EDGE_MARGIN = 3;
/** A new tunnel may run this many cells through existing open space before it must break into soil. */
const MAX_RUN_UP = 6;
const TUNNEL_MIN_LENGTH = 5;
const TUNNEL_LENGTH_SPREAD = 9;
const CHAMBER_CHANCE = 0.85;
/** The nest does not spread further than this from its entrance. */
const MAX_REACH = 60;
const PLAN_ATTEMPTS = 40;

const AROUND_4 = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/**
 * The colony's building plan and the state of the excavation.
 *
 * Planning marks soil cells as "to be dug" in the shape of a tunnel, usually
 * ending in a chamber. Ants then do the actual digging: a planned cell can be
 * dug once it touches open space, so a tunnel advances from its mouth.
 */
export class Nest {
  /** Per underground cell: 0, or the cell type it is planned to become. */
  readonly planned: Uint8Array;
  /** Per underground cell: 1 while an ant is digging it. */
  readonly claimed: Uint8Array;
  /** Per underground cell: the chamber it belongs to (dug or planned), or -1. */
  readonly chamberOf: Int16Array;
  readonly chambers: Chamber[] = [];
  /** Dug tunnel and chamber cells. */
  readonly open: number[] = [];
  /** Bumped whenever the set of diggable cells changes, so the dig field knows to be rebuilt. */
  revision = 0;
  /** Underground: steps to the nearest spot an ant can stand on to dig an unclaimed planned cell. */
  digField: Uint16Array;
  /** Planned cells that could be dug right now. */
  sites = 0;
  private readonly pendingCells = new Set<number>();
  private readonly world: World;

  constructor(world: World) {
    this.world = world;
    const size = world.width * world.height;
    this.planned = new Uint8Array(size);
    this.claimed = new Uint8Array(size);
    this.chamberOf = new Int16Array(size).fill(-1);
    this.digField = new Uint16Array(size).fill(UNREACHABLE);

    // Whatever the world starts with is the founding chamber.
    const founding: number[] = [];
    const cells = world.cells[Layer.Underground];
    for (let i = 0; i < size; i++) {
      if (cells[i] === Cell.Tunnel) this.open.push(i);
      if (cells[i] === Cell.Chamber) {
        this.open.push(i);
        founding.push(i);
      }
    }
    if (founding.length > 0) this.addChamber(founding, 0);
    this.rebuildChamberFields();
  }

  /** Cells planned but not yet dug. */
  get pending(): number {
    return this.pendingCells.size;
  }

  snapshot(): NestData {
    return {
      planned: packRuns(this.planned),
      claimed: packRuns(this.claimed),
      chamberOf: packRuns(this.chamberOf),
      chambers: this.chambers.map((chamber) => ({ cells: [...chamber.cells], remaining: chamber.remaining })),
      open: [...this.open],
      pending: [...this.pendingCells],
    };
  }

  /** Puts back a saved plan and excavation. The world's cells must already be the saved ones. */
  restore(data: NestData): void {
    const size = this.planned.length;
    unpackRuns(data.planned, this.planned);
    unpackRuns(data.claimed, this.claimed);
    unpackRuns(data.chamberOf, this.chamberOf);

    this.chambers.length = 0;
    for (const { cells, remaining } of data.chambers) {
      const field = new Uint16Array(size).fill(UNREACHABLE);
      this.chambers.push({ id: this.chambers.length, cells: [...cells], remaining, field });
    }
    this.open.length = 0;
    for (const cell of data.open) this.open.push(cell);
    this.pendingCells.clear();
    for (const cell of data.pending) this.pendingCells.add(cell);

    this.revision++;
    this.rebuildChamberFields();
    this.rebuildDigField();
  }

  /** Recomputes where diggers should go. Call after `revision` changes. */
  rebuildDigField(): void {
    const world = this.world;
    const { width } = world;
    const stands: number[] = [];
    let sites = 0;
    for (const cell of this.pendingCells) {
      if (this.claimed[cell]) continue;
      const x = cell % width;
      const y = (cell - x) / width;
      let reachable = false;
      for (const [dx, dy] of AROUND_4) {
        if (!world.isWalkable(Layer.Underground, x + dx, y + dy)) continue;
        stands.push(world.index(x + dx, y + dy));
        reachable = true;
      }
      if (reachable) sites++;
    }
    this.sites = sites;
    this.digField = distanceField(world, Layer.Underground, stands, this.digField);
  }

  /** Recomputes the way to every finished chamber. Call after the tunnels change. */
  rebuildChamberFields(): void {
    for (const chamber of this.chambers) {
      if (chamber.remaining > 0) continue;
      chamber.field = distanceField(this.world, Layer.Underground, chamber.cells, chamber.field);
    }
  }

  /**
   * Reserves a planned cell next to (x, y) for one ant to dig.
   * Returns the cell's index, or -1 if there is nothing free to dig from here.
   */
  claimNear(x: number, y: number): number {
    const world = this.world;
    for (const [dx, dy] of AROUND_4) {
      if (!world.inBounds(x + dx, y + dy)) continue;
      const cell = world.index(x + dx, y + dy);
      if (this.planned[cell] === 0 || this.claimed[cell]) continue;
      this.claimed[cell] = 1;
      this.revision++;
      return cell;
    }
    return -1;
  }

  /** Gives up a claim without digging, so another ant can take the cell. */
  release(cell: number): void {
    if (cell < 0 || !this.claimed[cell]) return;
    this.claimed[cell] = 0;
    this.revision++;
  }

  /** Opens a claimed cell: the soil becomes the tunnel or chamber it was planned as. */
  finishDig(cell: number): void {
    const type = this.planned[cell] as Cell;
    if (type === 0) return;
    const world = this.world;
    const x = cell % world.width;
    world.set(Layer.Underground, x, (cell - x) / world.width, type);
    this.planned[cell] = 0;
    this.claimed[cell] = 0;
    this.pendingCells.delete(cell);
    this.open.push(cell);
    const chamber = this.chamberOf[cell];
    if (chamber >= 0) this.chambers[chamber].remaining--;
    this.revision++;
  }

  /** The founding chamber, where the queen lives and the brood is raised. */
  get nursery(): Chamber | undefined {
    return this.chambers[0];
  }

  /**
   * A finished chamber picked at random, larger ones more often. The nursery is left
   * out as soon as there is any other chamber to use. Returns its id, or -1 if there is none.
   */
  randomChamber(rng: Rng): number {
    let total = 0;
    for (const chamber of this.chambers) {
      if (chamber.remaining === 0 && chamber.id !== 0) total += chamber.cells.length;
    }
    if (total === 0) return this.chambers.length > 0 ? 0 : -1;
    let pick = rng.int(total);
    for (const chamber of this.chambers) {
      if (chamber.remaining > 0 || chamber.id === 0) continue;
      pick -= chamber.cells.length;
      if (pick < 0) return chamber.id;
    }
    return -1;
  }

  /**
   * Plans one new tunnel branching off the existing nest, usually with a chamber at its end.
   * Returns false if no suitable spot was found this time.
   */
  plan(rng: Rng): boolean {
    const world = this.world;
    const entrance = world.entrances[0];
    if (!entrance || this.open.length === 0) return false;

    for (let attempt = 0; attempt < PLAN_ATTEMPTS; attempt++) {
      const start = this.open[rng.int(this.open.length)];
      const sx = start % world.width;
      const sy = (start - sx) / world.width;
      // Head roughly away from the entrance so the nest spreads instead of knotting up.
      const outward = Math.atan2(sy - entrance.y, sx - entrance.x);
      const tunnel = this.traceTunnel(
        sx,
        sy,
        outward + rng.range(-1.2, 1.2),
        TUNNEL_MIN_LENGTH + rng.int(TUNNEL_LENGTH_SPREAD),
        rng,
      );
      if (!tunnel) continue;
      if (Math.hypot(tunnel.endX - entrance.x, tunnel.endY - entrance.y) > MAX_REACH) continue;

      let chamber: number[] | null = null;
      if (rng.chance(CHAMBER_CHANCE)) {
        chamber = this.traceChamber(tunnel, rng);
        if (!chamber) continue;
      }

      for (const cell of tunnel.cells) this.markPlanned(cell, Cell.Tunnel);
      if (chamber) {
        for (const cell of chamber) this.markPlanned(cell, Cell.Chamber);
        this.addChamber(chamber, chamber.length);
      }
      this.revision++;
      return true;
    }
    return false;
  }

  private markPlanned(cell: number, type: Cell): void {
    this.planned[cell] = type;
    this.pendingCells.add(cell);
  }

  private addChamber(cells: number[], remaining: number): void {
    const id = this.chambers.length;
    for (const cell of cells) this.chamberOf[cell] = id;
    const field = new Uint16Array(this.world.width * this.world.height).fill(UNREACHABLE);
    this.chambers.push({ id, cells, remaining, field });
  }

  /**
   * Walks a gently curving line from an open cell out into the soil and collects the cells it
   * crosses. The result is one cell wide and connected edge to edge, so ants can walk it.
   * Returns null if the line hits rock, the map edge or another part of the nest.
   */
  private traceTunnel(
    sx: number,
    sy: number,
    startAngle: number,
    length: number,
    rng: Rng,
  ): { cells: number[]; own: Set<number>; endX: number; endY: number; angle: number } | null {
    const world = this.world;
    const cells: number[] = [];
    const own = new Set<number>();
    let angle = startAngle;
    let x = sx + 0.5;
    let y = sy + 0.5;
    let cx = sx;
    let cy = sy;
    let runUp = 0;

    // Returns false when the tunnel cannot go through (x, y).
    const add = (ax: number, ay: number): boolean => {
      if (!this.inside(ax, ay)) return false;
      const cell = world.index(ax, ay);
      if (own.has(cell)) return true;
      if (world.isWalkable(Layer.Underground, ax, ay)) {
        // Still crossing the space it starts from; running into open space later is a collision.
        return cells.length === 0 && ++runUp <= MAX_RUN_UP;
      }
      if (!this.canPlan(cell, cells.length >= 2)) return false;
      cells.push(cell);
      own.add(cell);
      return true;
    };

    for (let guard = 0; cells.length < length && guard < length * 8; guard++) {
      angle += rng.range(-0.12, 0.12);
      x += Math.cos(angle) * 0.5;
      y += Math.sin(angle) * 0.5;
      const nx = Math.floor(x);
      const ny = Math.floor(y);
      if (nx === cx && ny === cy) continue;
      // A diagonal move gets a corner cell so the tunnel stays walkable.
      if (nx !== cx && ny !== cy && !add(nx, cy)) return null;
      if (!add(nx, ny)) return null;
      cx = nx;
      cy = ny;
    }

    if (cells.length < TUNNEL_MIN_LENGTH) return null;
    return { cells, own, endX: cx + 0.5, endY: cy + 0.5, angle };
  }

  /** An oval of cells just past the end of a tunnel, or null if it would not fit. */
  private traceChamber(
    tunnel: { own: Set<number>; endX: number; endY: number; angle: number },
    rng: Rng,
  ): number[] | null {
    const world = this.world;
    const rx = rng.range(2.6, 4.6);
    const ry = rng.range(2.4, 4.0);
    // Centred so that the tunnel's last cell lies inside the oval.
    const reach = Math.min(rx, ry) * 0.85;
    const centreX = tunnel.endX + Math.cos(tunnel.angle) * reach;
    const centreY = tunnel.endY + Math.sin(tunnel.angle) * reach;

    const cells: number[] = [];
    for (let y = Math.floor(centreY - ry); y <= Math.ceil(centreY + ry); y++) {
      for (let x = Math.floor(centreX - rx); x <= Math.ceil(centreX + rx); x++) {
        const dx = (x + 0.5 - centreX) / rx;
        const dy = (y + 0.5 - centreY) / ry;
        if (dx * dx + dy * dy > 1) continue;
        if (!this.inside(x, y)) return null;
        const cell = world.index(x, y);
        // The end of the tunnel that lies inside the oval becomes part of the chamber.
        if (!tunnel.own.has(cell) && !this.canPlan(cell, true)) return null;
        cells.push(cell);
      }
    }
    return cells.length >= 12 ? cells : null;
  }

  private inside(x: number, y: number): boolean {
    const { width, height } = this.world;
    return x >= EDGE_MARGIN && y >= EDGE_MARGIN && x < width - EDGE_MARGIN && y < height - EDGE_MARGIN;
  }

  /**
   * True if a cell is plain soil that nothing else is planned for. With keepClear it must
   * also not touch any open or already planned cell, which leaves a wall between new work
   * and the rest of the nest.
   */
  private canPlan(cell: number, keepClear: boolean): boolean {
    const world = this.world;
    const cells = world.cells[Layer.Underground];
    if (cells[cell] !== Cell.Soil || this.planned[cell] !== 0) return false;

    const { width } = world;
    const x = cell % width;
    const y = (cell - x) / width;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        const neighbour = world.index(x + dx, y + dy);
        if (this.planned[neighbour] !== 0) return false;
        if (keepClear && CELL_INFO[cells[neighbour]].walkable) return false;
      }
    }
    return true;
  }
}
