import './style.css';
import { SPEEDS, TICKS_PER_SECOND, WORLD_HEIGHT, WORLD_WIDTH } from './config';
import { Camera } from './render/camera';
import { Renderer } from './render/renderer';
import { parseSeed, randomSeed } from './sim/rng';
import { Simulation } from './sim/simulation';
import { FixedStepper } from './sim/stepper';
import { Cell, CELL_INFO, Layer, type Point } from './sim/world';
import { Controls } from './ui/controls';
import { attachInput } from './ui/input';

/** Longest stretch of real time one frame may account for, e.g. after the tab was in the background. */
const MAX_FRAME_MS = 250;
const HUD_INTERVAL_MS = 500;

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
  let outside = 0;
  for (const ant of sim.colony.ants) if (ant.layer === Layer.Surface) outside++;
  controls.setColony({
    ants: sim.colony.ants.length,
    outside,
    digging: sim.colony.diggers,
    foodStored: sim.colony.foodStored,
    foodOnMap: sim.food.total,
    nestArea: sim.nestArea,
    chambers: sim.nest.chambers.filter((chamber) => chamber.remaining === 0).length,
  });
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
  url.searchParams.set('seed', String(sim.seed));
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
    if (sim.nest.planned[index] !== 0) name = sim.nest.claimed[index] ? 'Soil, being dug' : 'Soil, planned to dig';
    else if (cell === Cell.Chamber && sim.stores.amounts[index] > 0) name = `Chamber, ${sim.stores.amounts[index]} food`;
  } else if (sim.food.amounts[index] > 0) {
    name = `Food, ${sim.food.amounts[index]} units`;
  }
  controls.setCell(`${name} (${hover.x}, ${hover.y})`);
}

function seedFromUrl(): number | null {
  const text = new URLSearchParams(window.location.search).get('seed');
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
    },
  });
}
