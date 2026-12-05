import { CELL_INFO, type Layer, type World } from './world';

export const UNREACHABLE = 0xffff;

/** Scratch space for the breadth-first search, shared between calls. */
let queue = new Int32Array(0);

/**
 * Walking distance, in steps, from every walkable cell of a layer to the
 * nearest of the given source cells. Cells that cannot reach a source hold
 * UNREACHABLE. Stepping to ever-lower values leads to a source.
 */
export function distanceField(
  world: World,
  layer: Layer,
  sources: readonly number[],
  /** A buffer from an earlier call to overwrite, saving an allocation. */
  reuse?: Uint16Array,
): Uint16Array {
  const { width, height } = world;
  const size = width * height;
  const cells = world.cells[layer];
  const dist = reuse && reuse.length === size ? reuse : new Uint16Array(size);
  dist.fill(UNREACHABLE);
  if (queue.length < size) queue = new Int32Array(size);
  let head = 0;
  let tail = 0;

  for (const source of sources) {
    if (dist[source] === 0) continue;
    dist[source] = 0;
    queue[tail++] = source;
  }

  const visit = (j: number, d: number): void => {
    if (dist[j] !== UNREACHABLE || !CELL_INFO[cells[j]].walkable) return;
    dist[j] = d;
    queue[tail++] = j;
  };

  while (head < tail) {
    const i = queue[head++];
    const d = Math.min(dist[i] + 1, UNREACHABLE - 1);
    const x = i % width;
    if (x > 0) visit(i - 1, d);
    if (x < width - 1) visit(i + 1, d);
    if (i >= width) visit(i - width, d);
    if (i < size - width) visit(i + width, d);
  }

  return dist;
}

/**
 * Index of the neighbouring cell (of eight) closest to a source, or -1 if no
 * neighbour is closer than (cx, cy) itself. Diagonal steps are only allowed
 * when they do not cut across the corner of a blocked cell.
 */
export function downhill(world: World, field: Uint16Array, cx: number, cy: number): number {
  if (!world.inBounds(cx, cy)) return -1;
  let best = -1;
  let bestDist = field[world.index(cx, cy)];

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = cx + dx;
      const ny = cy + dy;
      if (!world.inBounds(nx, ny)) continue;
      const j = world.index(nx, ny);
      if (field[j] >= bestDist) continue;
      if (dx !== 0 && dy !== 0) {
        if (field[world.index(nx, cy)] === UNREACHABLE || field[world.index(cx, ny)] === UNREACHABLE) continue;
      }
      best = j;
      bestDist = field[j];
    }
  }
  return best;
}

/**
 * Index of the neighbouring cell (of eight) furthest from the sources, or -1 if no
 * neighbour is further than (cx, cy) itself. The mirror of downhill: following it
 * leads away from the sources by ground that can be walked on.
 */
export function uphill(world: World, field: Uint16Array, cx: number, cy: number): number {
  if (!world.inBounds(cx, cy)) return -1;
  let best = -1;
  let bestDist = field[world.index(cx, cy)];
  if (bestDist === UNREACHABLE) return -1;

  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue;
      const nx = cx + dx;
      const ny = cy + dy;
      if (!world.inBounds(nx, ny)) continue;
      const j = world.index(nx, ny);
      if (field[j] === UNREACHABLE || field[j] <= bestDist) continue;
      if (dx !== 0 && dy !== 0) {
        if (field[world.index(nx, cy)] === UNREACHABLE || field[world.index(cx, ny)] === UNREACHABLE) continue;
      }
      best = j;
      bestDist = field[j];
    }
  }
  return best;
}
