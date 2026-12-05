import { fbm, hash2 } from './noise';
import { Rng } from './rng';
import { Cell, Layer, World } from './world';

export interface WorldOptions {
  width: number;
  height: number;
  seed: number;
}

/** Radius around the nest kept free of water and rock, so the colony is never boxed in. */
const NEST_CLEARING = 26;
const WATER_LEVEL = 0.36;
const SHORE_WIDTH = 0.025;
const MOUND_RADIUS = 2;
const SHAFT_LENGTH = 7;
const FOUNDING_CHAMBER_RADIUS = 4;

/** Builds both layers of a world from a seed. The same seed always gives the same world. */
export function generateWorld({ width, height, seed }: WorldOptions): World {
  const world = new World(width, height);
  const rng = new Rng(seed);

  const nestX = Math.floor(width * rng.range(0.4, 0.6));
  const nestY = Math.floor(height * rng.range(0.35, 0.55));

  const surface = world.cells[Layer.Surface];
  const underground = world.cells[Layer.Underground];

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = world.index(x, y);
      const clearing = Math.max(0, 1 - Math.hypot(x - nestX, y - nestY) / NEST_CLEARING);

      const elevation = fbm(x / 56, y / 56, seed, 4) + clearing * 0.5;
      const rockiness = fbm(x / 18, y / 18, seed + 101, 3) - clearing * 0.6;
      const bareness = fbm(x / 12, y / 12, seed + 202, 2);

      let top: Cell = Cell.Grass;
      if (elevation < WATER_LEVEL) top = Cell.Water;
      else if (elevation < WATER_LEVEL + SHORE_WIDTH) top = Cell.Sand;
      else if (rockiness > 0.66) top = Cell.Rock;
      else if (bareness > 0.64) top = Cell.Dirt;
      surface[i] = top;

      const stone = fbm(x / 22, y / 22, seed + 303, 3) - clearing * 0.6;
      underground[i] = stone > 0.63 ? Cell.Rock : Cell.Soil;

      world.shade[Layer.Surface][i] = Math.floor(hash2(x, y, seed + 900) * 256);
      world.shade[Layer.Underground][i] = Math.floor(hash2(x, y, seed + 901) * 256);
    }
  }

  // Surface: a bare mound around the entrance hole.
  fillDisc(world, Layer.Surface, nestX, nestY, MOUND_RADIUS, Cell.Mound);
  world.set(Layer.Surface, nestX, nestY, Cell.Entrance);

  // Underground: the entrance, a short tunnel, and the founding chamber.
  for (let step = 1; step <= SHAFT_LENGTH; step++) {
    world.set(Layer.Underground, nestX, nestY + step, Cell.Tunnel);
  }
  fillDisc(
    world,
    Layer.Underground,
    nestX,
    nestY + SHAFT_LENGTH + FOUNDING_CHAMBER_RADIUS,
    FOUNDING_CHAMBER_RADIUS,
    Cell.Chamber,
  );
  world.set(Layer.Underground, nestX, nestY, Cell.Entrance);

  world.entrances.push({ x: nestX, y: nestY });
  return world;
}

function fillDisc(world: World, layer: Layer, cx: number, cy: number, radius: number, cell: Cell): void {
  const reach = radius + 0.4;
  for (let y = cy - radius; y <= cy + radius; y++) {
    for (let x = cx - radius; x <= cx + radius; x++) {
      if (Math.hypot(x - cx, y - cy) <= reach) world.set(layer, x, y, cell);
    }
  }
}
