import './style.css';
import { SPEEDS, TICKS_PER_SECOND, WORLD_HEIGHT, WORLD_WIDTH } from './config';
import {
  currentLanguage,
  LANGUAGE_KEY,
  localizePage,
  onLanguageChange,
  pickLanguage,
  setLanguage,
  t,
  type Language,
} from './i18n';
import { Camera } from './render/camera';
import { Renderer } from './render/renderer';
import { Fate } from './sim/ant';
import { BroodStage } from './sim/colony';
import { describeMovement, pick, stillThere, type Movement, type Selection } from './sim/inspect';
import { QUEEN_MAX_ENERGY, SPIDER_HEALTH } from './sim/params';
import { randomSeed } from './sim/rng';
import { loadSimulation, SaveError, saveSimulation } from './sim/save';
import { clockOf, dayOf, Simulation } from './sim/simulation';
import { spawnSpider } from './sim/spiders';
import { FixedStepper } from './sim/stepper';
import { Cell, Layer, type Point } from './sim/world';
import { Charts } from './ui/charts';
import { Controls, type Tool } from './ui/controls';
import { Guide } from './ui/guide';
import { attachInput } from './ui/input';
import { Inspector } from './ui/inspector';
import { Menu } from './ui/menu';
import { browserStore, download, readFile, SaveShelf } from './ui/storage';

/** Longest stretch of real time one frame may account for, e.g. after the tab was in the background. */
const MAX_FRAME_MS = 250;
const HUD_INTERVAL_MS = 500;
/** How often the card for the selected creature is refreshed. */
const CARD_INTERVAL_MS = 150;
/** A click selects the nearest creature within this many screen pixels (and never less than most of a cell). */
const PICK_RADIUS_PX = 14;
/** Share of the remaining distance the camera covers each frame while following. */
const FOLLOW_EASING = 0.16;
/** No more spiders than this at once, however many the user tries to let loose. */
const MAX_SPIDERS = 3;
/** The address-bar parameter that used to carry the world's seed. Nothing reads it any more. */
const OLD_SEED_PARAM = 'generation-key';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const camera = new Camera(WORLD_WIDTH, WORLD_HEIGHT);
const renderer = new Renderer(canvas);
const stepper = new FixedStepper(1000 / TICKS_PER_SECOND);

/** What the browser keeps between visits: the saves and the language. */
const store = browserStore();
const saves = new SaveShelf(store);

// The language is settled before anything is written on the page.
setLanguage(pickLanguage(store.getItem(LANGUAGE_KEY), navigator.languages));
localizePage();

let sim = new Simulation(randomSeed());
let paused = false;
let speedIndex = 0;
let layer: Layer = Layer.Surface;
let hover: Point | null = null;
let showFoodTrail = true;
let showHomeTrail = false;
let tool: Tool = 'inspect';
/** The creature the user clicked on, if any. */
let selection: Selection | null = null;
/** Whether the camera keeps the selection in the middle of the view. */
let follow = false;

const controls = new Controls({
  togglePause,
  openMenu: () => menu.open(),
  openLanguage: () => menu.open('settings'),
  setTool,
  toggleGuide: () => guide.toggle(),
  toggleCharts: () => charts.toggle(),
  toggleRain,
  setSpeed,
  setLayer: (next) => setLayer(next),
  toggleFoodTrail,
  toggleHomeTrail,
  fit: () => camera.fit(),
});

// While the menu is up the simulation stands still; it carries on as it was once the menu closes.
const menu = new Menu(document.getElementById('menu') as HTMLElement, {
  toggled: (open) => {
    if (open) showSaves();
  },
  save: saveToBrowser,
  load: (id) => restore(saves.read(id)),
  download: downloadSave,
  remove: deleteSave,
  loadFromFile,
  random: () => newWorld(randomSeed()),
  restart: () => newWorld(sim.seed),
  setLanguage: chooseLanguage,
});

const guide = new Guide(document.getElementById('guide') as HTMLElement, (open) => controls.setGuideOpen(open));

const charts = new Charts(document.getElementById('charts') as HTMLElement, (open) => {
  controls.setChartsOpen(open);
  if (open) charts.update(sim.history);
});

const inspector = new Inspector(document.getElementById('inspector') as HTMLElement, {
  close: () => select(null),
  setFollow: (on) => {
    follow = on;
  },
  openGuide: (topicId) => guide.open(topicId),
});

const updateHeldKeys = attachInput(canvas, camera, {
  togglePause,
  setSpeed,
  changeSpeed: (by) => setSpeed(Math.max(0, Math.min(SPEEDS.length - 1, speedIndex + by))),
  setTool,
  toggleGuide: () => guide.toggle(),
  toggleCharts: () => charts.toggle(),
  dismiss: () => {
    // Escape closes one thing at a time: the list of speeds, the menu (level by level), the
    // guide, then the selection. With nothing left to close, it opens the menu.
    if (controls.closeSpeedMenu()) return;
    if (menu.isOpen) menu.back();
    else if (guide.isOpen) guide.close();
    else if (selection) select(null);
    else menu.open();
  },
  modal: () => menu.isOpen,
  panned: () => setFollow(false),
  toggleLayer: () => setLayer(layer === Layer.Surface ? Layer.Underground : Layer.Surface),
  fit: () => {
    setFollow(false);
    camera.fit();
  },
  toggleFoodTrail,
  toggleHomeTrail,
  click: (point) => {
    if (tool === 'inspect') {
      select(pick(sim, layer, point.x, point.y, Math.max(0.9, PICK_RADIUS_PX / camera.zoom)));
      return;
    }
    // Everything else changes the surface, which is the only part of the world the user can change.
    if (layer !== Layer.Surface) {
      controls.toast(t().toasts.surfaceOnly);
      return;
    }
    const x = Math.floor(point.x);
    const y = Math.floor(point.y);
    if (tool === 'spider') placeSpider(point);
    else if (tool === 'food') sim.dropFood(x, y);
    else if (tool === 'rock') {
      if (sim.placeRocks(x, y) === 0) controls.toast(t().toasts.rockBlocked);
    } else if (sim.clearRocks(x, y) === 0) controls.toast(t().toasts.noRock);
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

/** Switches the layer on view. When the user does it, the camera stops chasing the selection. */
function setLayer(next: Layer, byUser = true): void {
  if (byUser) setFollow(false);
  layer = next;
  controls.setLayer(layer);
  showHover();
}

function setTool(next: Tool): void {
  tool = next;
  controls.setTool(tool);
  for (const name of ['food', 'rock', 'clear', 'spider'] as const) {
    canvas.classList.toggle(`tool-${name}`, tool === name);
  }
}

/** Starts a shower, or ends the one that is falling. The button follows the weather, not the click. */
function toggleRain(): void {
  if (sim.env.raining) sim.stopRain();
  else sim.startRain();
  controls.setRaining(sim.env.raining);
}

/** Lets a spider loose where the user clicked. */
function placeSpider(point: Point): void {
  const { world } = sim;
  const x = Math.floor(point.x);
  const y = Math.floor(point.y);
  // One let loose after dark or in the rain would turn round and leave at once.
  const words = t().toasts;
  if (sim.env.shelter) controls.toast(words.spidersSheltering);
  else if (sim.spiders.length >= MAX_SPIDERS) controls.toast(words.spidersEnough);
  else if (!world.inBounds(x, y) || !world.isWalkable(Layer.Surface, x, y)) controls.toast(words.spiderBlocked);
  else spawnSpider(sim, point.x, point.y);
}

/** "день 3, 14:20" for a moment of the run. */
function when(tick: number): string {
  return t().time.moment(dayOf(tick), clockOf(tick));
}

/** "5 декабря в 19:40" for a moment of real time. */
function savedWhen(time: number): string {
  return new Date(time).toLocaleString(t().locale, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}

/** "2026-12-05-20-02" for a moment of real time: a part of a file name that sorts by date. */
function fileStamp(time: number): string {
  const date = new Date(time);
  const two = (value: number): string => String(value).padStart(2, '0');
  const day = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  return `${day}-${two(date.getHours())}-${two(date.getMinutes())}`;
}

function showSaves(): void {
  menu.setSaves(
    saves.list().map((saved) => ({
      id: saved.id,
      title: t().saves.title(dayOf(saved.tick), clockOf(saved.tick), saved.workers),
      detail: t().saves.savedAt(savedWhen(saved.savedAt)),
    })),
  );
}

function saveToBrowser(): void {
  try {
    saves.add(saveSimulation(sim));
    controls.toast(t().toasts.saved(when(sim.tick)));
  } catch {
    controls.toast(t().toasts.saveNoRoom);
  }
  showSaves();
}

function downloadSave(id: string): void {
  const saved = saves.list().find((entry) => entry.id === id);
  const text = saves.text(id);
  if (!saved || text === null) {
    controls.toast(t().toasts.saveMissing);
    showSaves();
    return;
  }
  // The file is called the same in every language, so that saves sort together wherever they were made.
  download(text, `anthill-day-${dayOf(saved.tick)}-${fileStamp(saved.savedAt)}.json`);
  controls.toast(t().toasts.saveDownloaded);
}

function deleteSave(id: string): void {
  saves.remove(id);
  controls.toast(t().toasts.saveDeleted);
  showSaves();
}

function loadFromFile(file: File): void {
  readFile(file).then(restore, () => controls.toast(t().toasts.notSaveFile));
}

/** Replaces the running simulation with a saved one, if the data really is a save. */
function restore(data: unknown): void {
  try {
    adopt(loadSimulation(data));
    controls.toast(t().toasts.opened(when(sim.tick)));
  } catch (error) {
    if (!(error instanceof SaveError)) throw error;
    controls.toast(t().toasts.saveBroken);
  }
}

function setFollow(on: boolean): void {
  follow = on;
  inspector.setFollow(on);
}

/** Selects a creature (or nothing) and shows its card. Things that move are followed by the camera. */
function select(next: Selection | null): void {
  selection = next;
  setFollow(next !== null && (next.kind === 'ant' || next.kind === 'spider'));
  inspector.show(selection, movementOfSelection());
}

/** How the selected ant is choosing its way right now; null for anything that is not a living ant. */
function movementOfSelection(): Movement | null {
  if (!selection || selection.kind !== 'ant' || selection.ant.fate !== Fate.Alive) return null;
  return describeMovement(selection.ant, sim);
}

/** Eases the camera towards the selection and shows the layer it is on. */
function followSelection(alpha: number): void {
  if (!selection || !stillThere(selection)) {
    setFollow(false);
    return;
  }
  if (selection.kind !== 'ant' && selection.kind !== 'spider') return;
  const body = selection.kind === 'ant' ? selection.ant : selection.spider;
  const on = selection.kind === 'ant' ? selection.ant.layer : Layer.Surface;
  if (on !== layer) setLayer(on, false);
  const x = body.prevX + (body.x - body.prevX) * alpha;
  const y = body.prevY + (body.y - body.prevY) * alpha;
  camera.x += (x - camera.x) * FOLLOW_EASING;
  camera.y += (y - camera.y) * FOLLOW_EASING;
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
  adopt(new Simulation(seed));
}

/** Makes a simulation the one on screen. Every way of getting one starts in the menu, so the menu closes. */
function adopt(next: Simulation): void {
  sim = next;
  menu.close();
  select(null);
  charts.reset();
  charts.update(sim.history);
  stepper.reset();
  renderer.setWorld(sim.world);
  controls.setClock(sim.day, sim.clock, sim.tick);
  showColony();
  showHover();
}

function showHover(): void {
  if (!hover || !sim.world.inBounds(hover.x, hover.y)) {
    controls.setCell('');
    return;
  }
  const cell = sim.world.get(layer, hover.x, hover.y);
  const index = sim.world.index(hover.x, hover.y);
  const words = t().hover;
  let name = t().cells[cell];
  if (layer === Layer.Underground) {
    const queen = sim.colony.queen;
    if (queen && Math.floor(queen.x) === hover.x && Math.floor(queen.y) === hover.y) {
      name = queen.alive ? words.queen : words.queenDead;
    } else if (sim.nest.planned[index] !== 0) {
      name = sim.nest.claimed[index] ? words.soilDigging : words.soilPlanned;
    } else if (cell === Cell.Chamber && sim.stores.amounts[index] > 0) {
      name = words.chamberFood(sim.stores.amounts[index]);
    }
  } else {
    const { x, y } = hover;
    const spider = sim.spiders.find((s) => Math.hypot(s.x - x - 0.5, s.y - y - 0.5) < 1.6);
    if (spider) name = words.spider(Math.round(Math.max(0, spider.health / SPIDER_HEALTH) * 100));
    else if (sim.food.amounts[index] > 0) name = words.food(sim.food.amounts[index]);
  }
  controls.setCell(`${name} (${hover.x}, ${hover.y})`);
}

/** Switches the interface to a language the user picked, and remembers the choice for the next visit. */
function chooseLanguage(next: Language): void {
  setLanguage(next);
  try {
    store.setItem(LANGUAGE_KEY, next);
  } catch {
    // With no room left in the browser the choice simply lasts until the page is closed.
  }
}

/** Writes everything on screen again, in the language in force. */
function showLanguage(): void {
  localizePage();
  controls.localize();
  menu.localize(currentLanguage());
  guide.localize();
  charts.localize();
  charts.update(sim.history);
  inspector.localize();
  inspector.show(selection, movementOfSelection());
  showSaves();
  showColony();
  showHover();
  controls.setClock(sim.day, sim.clock, sim.tick);
}

/** Takes the old seed parameter out of the address, so that a link does not seem to mean a map. */
function forgetSeedInUrl(): void {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(OLD_SEED_PARAM)) return;
  url.searchParams.delete(OLD_SEED_PARAM);
  window.history.replaceState(null, '', url);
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
let cardSince = lastFrame;

function frame(now: number): void {
  const dt = Math.min(now - lastFrame, MAX_FRAME_MS);
  lastFrame = now;

  updateHeldKeys(dt);

  if (!paused && !menu.isOpen) {
    const steps = stepper.advance(dt * SPEEDS[speedIndex]);
    for (let i = 0; i < steps; i++) sim.step();
    hudTicks += steps;
  }

  // The weather turns by itself as well as at the user's word.
  controls.setRaining(sim.env.raining);

  if (follow) followSelection(stepper.alpha);
  const movement = movementOfSelection();

  renderer.draw(camera, {
    sim,
    layer,
    hover,
    alpha: stepper.alpha,
    showFoodTrail,
    showHomeTrail,
    selection,
    movement,
  });

  if (selection && now - cardSince >= CARD_INTERVAL_MS) {
    cardSince = now;
    inspector.show(selection, movement);
  }

  hudFrames++;
  const hudElapsed = now - hudSince;
  if (hudElapsed >= HUD_INTERVAL_MS) {
    controls.setPerf((hudFrames * 1000) / hudElapsed, (hudTicks * 1000) / hudElapsed);
    hudSince = now;
    hudFrames = 0;
    hudTicks = 0;
    showColony();
    charts.update(sim.history);
  }
  controls.setClock(sim.day, sim.clock, sim.tick);

  requestAnimationFrame(frame);
}

forgetSeedInUrl();
onLanguageChange(showLanguage);
menu.localize(currentLanguage());
renderer.setWorld(sim.world);
controls.setPaused(paused);
controls.setSpeed(speedIndex);
controls.setLayer(layer);
controls.setTrails(showFoodTrail, showHomeTrail);
controls.setGuideOpen(false);
controls.setChartsOpen(false);
showSaves();
setTool(tool);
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
      guide,
      charts,
      menu,
      select,
      get selection() {
        return selection;
      },
      spawnSpider: (x?: number, y?: number) => spawnSpider(sim, x, y),
    },
  });
}
