import './style.css';
import { SPEEDS, TICKS_PER_SECOND, WORLD_HEIGHT, WORLD_WIDTH } from './config';
import { Camera } from './render/camera';
import { Renderer } from './render/renderer';
import { BroodStage } from './sim/colony';
import { QUEEN_MAX_ENERGY, SPIDER_HEALTH } from './sim/params';
import { parseSeed, randomSeed } from './sim/rng';
import { Simulation } from './sim/simulation';
import { spawnSpider } from './sim/spiders';
import { FixedStepper } from './sim/stepper';
import { Cell, CELL_INFO, Layer, type Point } from './sim/world';
import { Controls } from './ui/controls';
import { count, n } from './ui/format';
import { attachInput } from './ui/input';

/** Longest stretch of real time one frame may account for, e.g. after the tab was in the background. */
const MAX_FRAME_MS = 250;
const HUD_INTERVAL_MS = 500;
/** The address-bar parameter that carries the world's seed, so a link reopens the same world. */
const SEED_PARAM = 'generation-key';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const camera = new Camera(WORLD_WIDTH, WORLD_HEIGHT);
const renderer = new Renderer(canvas);
const stepper = new FixedStepper(1000 / TICKS_PER_SECOND);

let sim = new Simulation(seedFromUrl() ?? randomSeed());
let paused = false;
let speedIndex = 0;
let layer: Layer = Layer.Surface;
let hover: Point | null = null;
let showFoodTrail = true;
let showHomeTrail = false;

const controls = new Controls({
  togglePause,
  setSpeed,
  setLayer,
  toggleFoodTrail,
  toggleHomeTrail,
  generate: (text) => newWorld(text.trim() === '' ? randomSeed() : parseSeed(text)),
  random: () => newWorld(randomSeed()),
  fit: () => camera.fit(),
});

const updateHeldKeys = attachInput(canvas, camera, {
  togglePause,
  setSpeed,
  toggleLayer: () => setLayer(layer === Layer.Surface ? Layer.Underground : Layer.Surface),
  fit: () => camera.fit(),
  toggleFoodTrail,
  toggleHomeTrail,
  click: (cell) => {
    // Feeding only makes sense on the surface, on ground ants can reach.
    if (layer === Layer.Surface) sim.dropFood(cell.x, cell.y);
  },
  hover: (cell) => {
    hover = cell;
    showHover();
  },
});

function togglePause(): void {
  paused = !paused;
  controls.setPaused(paused);
}

function setSpeed(index: number): void {
  speedIndex = index;
  controls.setSpeed(index);
}

function setLayer(next: Layer): void {
  layer = next;
  controls.setLayer(layer);
  showHover();
}

function toggleFoodTrail(): void {
  showFoodTrail = !showFoodTrail;
  controls.setTrails(showFoodTrail, showHomeTrail);
}

function toggleHomeTrail(): void {
  showHomeTrail = !showHomeTrail;
  controls.setTrails(showFoodTrail, showHomeTrail);
}

function showColony(): void {
  const colony = sim.colony;
  const { queen, stats } = colony;
  let outside = 0;
  for (const ant of colony.ants) if (ant.layer === Layer.Surface) outside++;
  const spider = sim.spiders.length > 0 ? sim.spiders[0] : null;
  controls.setColony({
    queen: queen && {
      alive: queen.alive,
      hungry: queen.hungry,
      energy: queen.energy / QUEEN_MAX_ENERGY,
      eggsLaid: queen.eggsLaid,
    },
    workers: colony.ants.length,
    outside,
    digging: colony.diggers,
    nursing: colony.nurses,
    eggs: colony.countBrood(BroodStage.Egg),
    larvae: colony.countBrood(BroodStage.Larva),
    pupae: colony.countBrood(BroodStage.Pupa),
    foodStored: sim.stores.total,
    foodOnMap: sim.food.total,
    nestArea: sim.nestArea,
    chambers: sim.nest.chambers.filter((chamber) => chamber.remaining === 0).length,
    born: stats.born,
    diedOfAge: stats.diedOfAge,
    starved: stats.starved,
    broodLost: stats.broodLost,
    killed: stats.killed,
    spidersKilled: stats.spidersKilled,
    spider: spider ? { health: Math.max(0, spider.health / SPIDER_HEALTH), leaving: spider.leaving > 0 } : null,
  });

  const env = sim.env;
  controls.setSky({ timeOfDay: sim.timeOfDay, light: env.light, night: env.night, raining: env.raining });
}

function newWorld(seed: number): void {
  sim = new Simulation(seed);
  stepper.reset();
  renderer.setWorld(sim.world);
  controls.setSeed(sim.seed);
  controls.setClock(sim.day, sim.clock, sim.tick);
  showColony();
  showHover();

  const url = new URL(window.location.href);
  url.searchParams.set(SEED_PARAM, String(sim.seed));
  window.history.replaceState(null, '', url);
}

function showHover(): void {
  if (!hover || !sim.world.inBounds(hover.x, hover.y)) {
    controls.setCell('');
    return;
  }
  const cell = sim.world.get(layer, hover.x, hover.y);
  const index = sim.world.index(hover.x, hover.y);
  let name = CELL_INFO[cell].name;
  if (layer === Layer.Underground) {
    const queen = sim.colony.queen;
    if (queen && Math.floor(queen.x) === hover.x && Math.floor(queen.y) === hover.y) {
      name = queen.alive ? 'Королева' : 'Королева, мертва';
    } else if (sim.nest.planned[index] !== 0) {
      name = sim.nest.claimed[index] ? 'Грунт, идёт раскопка' : 'Грунт, намечен к раскопке';
    } else if (cell === Cell.Chamber && sim.stores.amounts[index] > 0) {
      name = `Камера, еды: ${n(sim.stores.amounts[index])}`;
    }
  } else {
    const { x, y } = hover;
    const spider = sim.spiders.find((s) => Math.hypot(s.x - x - 0.5, s.y - y - 0.5) < 1.6);
    if (spider) name = `Паук, силы ${Math.round(Math.max(0, spider.health / SPIDER_HEALTH) * 100)}%`;
    else if (sim.food.amounts[index] > 0) {
      name = `Еда, ${count(sim.food.amounts[index], 'единица', 'единицы', 'единиц')}`;
    }
  }
  controls.setCell(`${name} (${hover.x}, ${hover.y})`);
}

function seedFromUrl(): number | null {
  const text = new URLSearchParams(window.location.search).get(SEED_PARAM);
  return text ? parseSeed(text) : null;
}

// Keep the canvas matched to its on-screen size; fit the map the first time we know that size.
let fitted = false;
new ResizeObserver(() => {
  const { clientWidth, clientHeight } = canvas;
  if (clientWidth === 0 || clientHeight === 0) return;
  renderer.resize(clientWidth, clientHeight, window.devicePixelRatio || 1);
  camera.setViewport(clientWidth, clientHeight);
  if (!fitted) {
    camera.fit();
    fitted = true;
  }
}).observe(canvas);

let lastFrame = performance.now();
let hudSince = lastFrame;
let hudFrames = 0;
let hudTicks = 0;

function frame(now: number): void {
  const dt = Math.min(now - lastFrame, MAX_FRAME_MS);
  lastFrame = now;

  updateHeldKeys(dt);

  if (!paused) {
    const steps = stepper.advance(dt * SPEEDS[speedIndex]);
    for (let i = 0; i < steps; i++) sim.step();
    hudTicks += steps;
  }

  renderer.draw(camera, {
    sim,
    layer,
    hover,
    alpha: stepper.alpha,
    showFoodTrail,
    showHomeTrail,
  });

  hudFrames++;
  const hudElapsed = now - hudSince;
  if (hudElapsed >= HUD_INTERVAL_MS) {
    controls.setPerf((hudFrames * 1000) / hudElapsed, (hudTicks * 1000) / hudElapsed);
    hudSince = now;
    hudFrames = 0;
    hudTicks = 0;
    showColony();
  }
  controls.setClock(sim.day, sim.clock, sim.tick);

  requestAnimationFrame(frame);
}

renderer.setWorld(sim.world);
controls.setSeed(sim.seed);
controls.setPaused(paused);
controls.setSpeed(speedIndex);
controls.setLayer(layer);
controls.setTrails(showFoodTrail, showHomeTrail);
showColony();
requestAnimationFrame(frame);

if (import.meta.env.DEV) {
  // Handy for poking at the simulation from the browser console.
  Object.assign(window, {
    anthill: {
      get sim() {
        return sim;
      },
      camera,
      renderer,
      spawnSpider: (x?: number, y?: number) => spawnSpider(sim, x, y),
    },
  });
}
