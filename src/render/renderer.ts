import { AntState, Cargo, Fate, type Ant } from '../sim/ant';
import { BroodStage, type Queen } from '../sim/colony';
import type { Movement, Selection } from '../sim/inspect';
import { LARVA_TICKS, SPIDER_HEALTH } from '../sim/params';
import type { Simulation } from '../sim/simulation';
import { CELL_INFO, Layer, type Cell, type Point, type World } from '../sim/world';
import type { Camera } from './camera';
import {
  ANT_COLOR,
  BACKGROUND,
  BROOD_COLOR,
  BROOD_OUTLINE,
  DEAD_COLOR,
  FOOD_COLOR,
  FOOD_TRAIL_COLOR,
  HOME_TRAIL_COLOR,
  NIGHT_TINT,
  PALETTE,
  PLAN_COLOR,
  QUEEN_COLOR,
  QUEEN_RING,
  RAIN_COLOR,
  RAIN_TINT,
  SELECTION_COLOR,
  SOIL_COLOR,
  SPIDER_COLOR,
  SPIDER_MARK,
  SPIDER_RING,
} from './palette';

/** Everything one frame needs to know. */
export interface Scene {
  sim: Simulation;
  layer: Layer;
  hover: Point | null;
  /** Progress from the previous tick to the current one, 0..1, for gliding ants between ticks. */
  alpha: number;
  showFoodTrail: boolean;
  showHomeTrail: boolean;
  /** The creature the user is looking at, ringed on the map. */
  selection: Selection | null;
  /** How the selected ant is choosing its way, drawn as its sensors or its route. */
  movement: Movement | null;
}

const LAYERS = [Layer.Surface, Layer.Underground] as const;

/** Solid underground cells next to open space are darkened, which outlines tunnels and chambers. */
const WALL_SHADE = 0.7;
const GRID_MIN_ZOOM = 14;
/** From this zoom on, ants are drawn with a body, legs and antennae instead of a dash. */
const DETAIL_MIN_ZOOM = 9;
const TRAIL_VISIBLE_ABOVE = 0.008;
/** From this zoom on, brood get a thin outline so they stand out from the chamber floor. */
const BROOD_OUTLINE_MIN_ZOOM = 6;
const BROOD_STAGES = [BroodStage.Egg, BroodStage.Larva, BroodStage.Pupa] as const;
/** The queen is drawn this many times the size of a worker. */
const QUEEN_SCALE = 1.9;
/** In a downpour there is one streak of rain for every this many square pixels of view. */
const RAIN_AREA_PER_STREAK = 2600;
const RAIN_MAX_STREAKS = 900;

/**
 * Draws the world to the canvas. Each layer's terrain is baked once into a
 * one-pixel-per-cell image and only re-baked when that layer changes. Trails
 * and food go into a second image of the same size that is refreshed every
 * frame, and ants are drawn on top as shapes.
 */
export class Renderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private world: World | null = null;
  private readonly baked: [HTMLCanvasElement, HTMLCanvasElement];
  private readonly bakedRevision: [number, number] = [-1, -1];
  private readonly overlay: HTMLCanvasElement;
  private overlayImage: ImageData | null = null;
  private dpr = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = get2d(canvas);
    this.baked = [document.createElement('canvas'), document.createElement('canvas')];
    this.overlay = document.createElement('canvas');
  }

  setWorld(world: World): void {
    this.world = world;
    for (const layer of LAYERS) {
      this.baked[layer].width = world.width;
      this.baked[layer].height = world.height;
      this.bakedRevision[layer] = -1;
    }
    this.overlay.width = world.width;
    this.overlay.height = world.height;
    this.overlayImage = get2d(this.overlay).createImageData(world.width, world.height);
  }

  /** Matches the canvas backing store to its on-screen size. */
  resize(cssWidth: number, cssHeight: number, dpr: number): void {
    this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(cssWidth * dpr));
    this.canvas.height = Math.max(1, Math.round(cssHeight * dpr));
  }

  draw(camera: Camera, scene: Scene): void {
    const { ctx, canvas, dpr } = this;
    const world = this.world;
    const { layer, hover } = scene;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!world) return;

    if (this.bakedRevision[layer] !== world.revision[layer]) this.bake(world, layer);

    // World units -> device pixels. Offsets are rounded so cell edges stay crisp.
    const scale = camera.zoom * dpr;
    const offsetX = Math.round((camera.viewWidth / 2) * dpr - camera.x * scale);
    const offsetY = Math.round((camera.viewHeight / 2) * dpr - camera.y * scale);
    ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.baked[layer], 0, 0);

    if (layer === Layer.Surface) this.paintSurfaceOverlay(scene);
    else this.paintNestOverlay(scene);
    ctx.drawImage(this.overlay, 0, 0);

    const px = dpr / scale; // one CSS pixel in world units

    if (camera.zoom >= GRID_MIN_ZOOM) this.drawGrid(camera, world, px);

    ctx.lineWidth = 2 * px;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
    ctx.strokeRect(0, 0, world.width, world.height);

    // Brood lie on the floor under the workers; the queen goes on top so the crowd never hides her.
    if (layer === Layer.Underground) this.drawBrood(camera, scene, px);
    this.drawAnts(camera, scene, px);
    const queen = scene.sim.colony.queen;
    if (queen && layer === Layer.Underground) this.drawQueen(camera, queen, px);
    if (layer === Layer.Surface) {
      this.drawSpiders(camera, scene, px);
      this.drawSky(scene, world);
    }
    this.drawSelection(scene, world, px);
    this.drawEntranceMarkers(camera, world, layer, px);

    if (hover && camera.zoom >= 5 && world.inBounds(hover.x, hover.y)) {
      ctx.lineWidth = 1.5 * px;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.strokeRect(hover.x, hover.y, 1, 1);
    }

    if (layer === Layer.Surface && scene.sim.env.rain > 0) this.drawRain(scene);
  }

  /** Rings the selected creature and, for an ant, shows how it is finding its way. */
  private drawSelection(scene: Scene, world: World, px: number): void {
    const { ctx } = this;
    const { selection, movement, layer, alpha } = scene;
    if (!selection) return;

    let x: number;
    let y: number;
    let radius: number;
    let on: Layer = Layer.Underground;
    switch (selection.kind) {
      case 'ant': {
        const ant = selection.ant;
        if (ant.fate !== Fate.Alive) return;
        on = ant.layer;
        x = ant.prevX + (ant.x - ant.prevX) * alpha;
        y = ant.prevY + (ant.y - ant.prevY) * alpha;
        radius = 1.25;
        break;
      }
      case 'queen':
        x = selection.queen.x;
        y = selection.queen.y;
        radius = 2.3;
        break;
      case 'brood':
        if (!selection.brood.alive) return;
        x = selection.brood.x;
        y = selection.brood.y;
        radius = 0.8;
        break;
      case 'spider': {
        const spider = selection.spider;
        if (!spider.alive) return;
        on = Layer.Surface;
        x = spider.prevX + (spider.x - spider.prevX) * alpha;
        y = spider.prevY + (spider.y - spider.prevY) * alpha;
        radius = 3.2;
        break;
      }
    }
    if (on !== layer) return;

    if (movement) this.drawMovement(movement, x, y, world.width, px);

    radius = Math.max(radius, 9 * px);
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.lineWidth = 4 * px;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.stroke();
    ctx.lineWidth = 2 * px;
    ctx.strokeStyle = SELECTION_COLOR;
    ctx.stroke();
  }

  /** The three scent sensors of a foraging ant, or the route or target of one that knows where it is going. */
  private drawMovement(movement: Movement, x: number, y: number, worldWidth: number, px: number): void {
    const { ctx } = this;
    if (movement.kind === 'idle') return;

    if (movement.kind === 'sensors') {
      const scent = movement.scent === 'food' ? FOOD_TRAIL_COLOR : HOME_TRAIL_COLOR;
      movement.readings.forEach((reading, index) => {
        const chosen = index === movement.chosen;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(reading.x, reading.y);
        ctx.lineWidth = (chosen ? 2.2 : 1) * px;
        ctx.strokeStyle = chosen ? SELECTION_COLOR : 'rgba(255, 255, 255, 0.5)';
        ctx.stroke();

        // The stronger the scent a sensor reads, the bigger its dot.
        const size = Math.max(0.42 + 0.55 * Math.min(1, reading.scent), 5 * px);
        ctx.beginPath();
        ctx.arc(reading.x, reading.y, reading.food ? Math.max(size, 0.8) : size, 0, Math.PI * 2);
        if (reading.blocked) ctx.fillStyle = 'rgba(40, 40, 44, 0.85)';
        else if (reading.food) ctx.fillStyle = `rgb(${FOOD_COLOR[0]}, ${FOOD_COLOR[1]}, ${FOOD_COLOR[2]})`;
        else if (reading.scent > 0) ctx.fillStyle = `rgba(${scent[0]}, ${scent[1]}, ${scent[2]}, 0.9)`;
        else ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.fill();
        ctx.lineWidth = (chosen ? 2.2 : 1.2) * px;
        ctx.strokeStyle = SELECTION_COLOR;
        ctx.stroke();
      });
      return;
    }

    // A route or a straight line to a target: a dashed line ending in a dot.
    let endX = x;
    let endY = y;
    ctx.beginPath();
    ctx.moveTo(x, y);
    if (movement.kind === 'route') {
      for (const cell of movement.cells) {
        endX = (cell % worldWidth) + 0.5;
        endY = Math.floor(cell / worldWidth) + 0.5;
        ctx.lineTo(endX, endY);
      }
    } else {
      endX = movement.x;
      endY = movement.y;
      ctx.lineTo(endX, endY);
    }
    ctx.setLineDash([5 * px, 4 * px]);
    ctx.lineWidth = 3.5 * px;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.stroke();
    ctx.lineWidth = 1.8 * px;
    ctx.strokeStyle = SELECTION_COLOR;
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(endX, endY, Math.max(0.3, 4 * px), 0, Math.PI * 2);
    ctx.fillStyle = SELECTION_COLOR;
    ctx.fill();
  }

  /** Darkens the surface at night and greys it in the rain. */
  private drawSky(scene: Scene, world: World): void {
    const { ctx } = this;
    const env = scene.sim.env;
    const dark = (1 - env.light) * NIGHT_TINT[3];
    if (dark > 0) {
      ctx.fillStyle = `rgba(${NIGHT_TINT[0]}, ${NIGHT_TINT[1]}, ${NIGHT_TINT[2]}, ${dark.toFixed(3)})`;
      ctx.fillRect(0, 0, world.width, world.height);
    }
    const wet = env.rain * RAIN_TINT[3];
    if (wet > 0) {
      ctx.fillStyle = `rgba(${RAIN_TINT[0]}, ${RAIN_TINT[1]}, ${RAIN_TINT[2]}, ${wet.toFixed(3)})`;
      ctx.fillRect(0, 0, world.width, world.height);
    }
  }

  /** Slanting streaks across the whole view, drawn in screen pixels so they ignore the camera. */
  private drawRain(scene: Scene): void {
    const { ctx, canvas, dpr } = this;
    const strength = scene.sim.env.rain;
    const time = scene.sim.tick + scene.alpha;
    const width = canvas.width;
    const height = canvas.height;
    const area = (width * height) / (dpr * dpr);
    const streaks = Math.min(RAIN_MAX_STREAKS, Math.round((area / RAIN_AREA_PER_STREAK) * strength));
    const length = 15 * dpr;
    const slant = -0.3;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.beginPath();
    for (let i = 0; i < streaks; i++) {
      // Each streak keeps its own lane and speed, and wraps round when it leaves the view.
      const fall = (9 + 7 * scatter(i, 3)) * dpr * time;
      const x = wrap(scatter(i, 1) * width + fall * slant, width + length) - length * 0.5;
      const y = wrap(scatter(i, 2) * height + fall, height + length) - length;
      ctx.moveTo(x, y);
      ctx.lineTo(x + length * slant, y + length);
    }
    ctx.lineWidth = dpr;
    ctx.strokeStyle = `rgba(${RAIN_COLOR[0]}, ${RAIN_COLOR[1]}, ${RAIN_COLOR[2]}, ${(0.18 + 0.3 * strength).toFixed(3)})`;
    ctx.stroke();
  }

  /** Spiders: eight bent legs round a two-part body, about three cells across. */
  private drawSpiders(camera: Camera, scene: Scene, px: number): void {
    const { ctx } = this;
    const { sim, alpha } = scene;

    for (const spider of sim.spiders) {
      const x = spider.prevX + (spider.x - spider.prevX) * alpha;
      const y = spider.prevY + (spider.y - spider.prevY) * alpha;
      const moving = spider.x !== spider.prevX || spider.y !== spider.prevY;
      const swing = moving ? Math.sin((sim.tick + alpha) * 0.55 + spider.id) * 0.2 : 0;

      ctx.save();
      // A spider that has had enough fades out as it walks off.
      if (spider.leaving > 0) ctx.globalAlpha = Math.min(1, spider.leaving / 120);

      // Zoomed out it is only a few pixels across, so a ring points it out.
      if (camera.zoom < DETAIL_MIN_ZOOM) {
        ctx.beginPath();
        ctx.arc(x, y, 3.4, 0, Math.PI * 2);
        ctx.lineWidth = 1.5 * px;
        ctx.strokeStyle = SPIDER_RING;
        ctx.stroke();
      }

      ctx.translate(x, y);
      ctx.rotate(spider.heading);

      // Legs: four pairs fanned from front to back, each with a knee; neighbours swing in turn.
      ctx.beginPath();
      for (let leg = 0; leg < 4; leg++) {
        const root = 0.5 - leg * 0.2;
        const fan = (1.5 - leg) * 0.6;
        const shift = leg % 2 === 0 ? swing : -swing;
        for (let side = -1; side <= 1; side += 2) {
          const sway = shift * side;
          ctx.moveTo(root, side * 0.22);
          ctx.lineTo(root + fan * 0.6 + sway * 0.5, side * 1.0);
          ctx.lineTo(root + fan * 1.3 + sway, side * 1.75);
        }
      }
      ctx.lineWidth = 0.12;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.strokeStyle = SPIDER_COLOR;
      ctx.stroke();
      ctx.lineCap = 'butt';

      // Body: a big abdomen behind a smaller front part.
      ctx.fillStyle = SPIDER_COLOR;
      ctx.beginPath();
      ctx.ellipse(-0.72, 0, 0.74, 0.6, 0, 0, Math.PI * 2);
      ctx.moveTo(0.76, 0);
      ctx.ellipse(0.32, 0, 0.44, 0.38, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = SPIDER_MARK;
      ctx.beginPath();
      ctx.ellipse(-0.78, 0, 0.34, 0.15, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Once the ants have hurt it, a bar above shows how much fight it has left.
      if (spider.health < SPIDER_HEALTH && spider.leaving === 0) {
        const left = Math.max(0, spider.health / SPIDER_HEALTH);
        const barWidth = Math.max(2.6, 26 * px);
        const barHeight = Math.max(0.22, 3 * px);
        const top = y - 2.4 - barHeight;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
        ctx.fillRect(x - barWidth / 2, top, barWidth, barHeight);
        ctx.fillStyle = SPIDER_RING;
        ctx.fillRect(x - barWidth / 2, top, barWidth * left, barHeight);
      }
    }
  }

  /** Repaints the per-frame image for the underground: the building plan and the food stores. */
  private paintNestOverlay(scene: Scene): void {
    const image = this.overlayImage;
    if (!image) return;
    const data = image.data;
    const { planned, claimed } = scene.sim.nest;
    const stores = scene.sim.stores.amounts;

    for (let i = 0, o = 0; i < planned.length; i++, o += 4) {
      if (planned[i] !== 0) {
        // Planned soil is faintly lit; the cell an ant is working on is brighter.
        data[o] = PLAN_COLOR[0];
        data[o + 1] = PLAN_COLOR[1];
        data[o + 2] = PLAN_COLOR[2];
        data[o + 3] = claimed[i] ? 120 : 34;
      } else if (stores[i] > 0) {
        data[o] = FOOD_COLOR[0];
        data[o + 1] = FOOD_COLOR[1];
        data[o + 2] = FOOD_COLOR[2];
        data[o + 3] = 50 + Math.min(150, stores[i] * 5);
      } else {
        data[o + 3] = 0;
      }
    }

    get2d(this.overlay).putImageData(image, 0, 0);
  }

  /** Repaints the per-frame image for the surface: scent trails, with food on top. */
  private paintSurfaceOverlay(scene: Scene): void {
    const image = this.overlayImage;
    if (!image) return;
    const { sim, showFoodTrail, showHomeTrail } = scene;
    const data = image.data;
    const food = sim.food.amounts;
    const toFood = sim.toFood.values;
    const toHome = sim.toHome.values;
    const [fr, fg, fb] = FOOD_TRAIL_COLOR;
    const [hr, hg, hb] = HOME_TRAIL_COLOR;

    for (let i = 0, o = 0; i < food.length; i++, o += 4) {
      const amount = food[i];
      if (amount > 0) {
        data[o] = FOOD_COLOR[0];
        data[o + 1] = FOOD_COLOR[1];
        data[o + 2] = FOOD_COLOR[2];
        data[o + 3] = 150 + Math.min(105, amount * 7);
        continue;
      }

      const f = showFoodTrail ? toFood[i] : 0;
      const h = showHomeTrail ? toHome[i] : 0;
      if (f < TRAIL_VISIBLE_ABOVE && h < TRAIL_VISIBLE_ABOVE) {
        data[o + 3] = 0;
        continue;
      }

      // Square root lifts faint trails into view; the two scents are mixed by their opacity.
      const fa = Math.min(1, Math.sqrt(f)) * 0.85;
      const ha = Math.min(1, Math.sqrt(h)) * 0.5;
      const sum = fa + ha;
      data[o] = (fr * fa + hr * ha) / sum;
      data[o + 1] = (fg * fa + hg * ha) / sum;
      data[o + 2] = (fb * fa + hb * ha) / sum;
      data[o + 3] = Math.max(fa, ha) * 255;
    }

    get2d(this.overlay).putImageData(image, 0, 0);
  }

  /** Eggs, larvae and pupae lying on the nursery floor, one batch per stage. */
  private drawBrood(camera: Camera, scene: Scene, px: number): void {
    const { ctx } = this;
    const brood = scene.sim.colony.brood;
    if (brood.length === 0) return;
    const outlined = camera.zoom >= BROOD_OUTLINE_MIN_ZOOM;
    // Zoomed out, nothing gets smaller than about two pixels across.
    const smallest = 0.9 * px;

    for (const stage of BROOD_STAGES) {
      ctx.beginPath();
      for (const item of brood) {
        if (item.stage !== stage) continue;
        let long = 0.2;
        let wide = 0.14;
        if (stage === BroodStage.Larva) {
          // Larvae fatten up as they are fed.
          const grown = item.growth / LARVA_TICKS;
          long = 0.24 + 0.2 * grown;
          wide = 0.15 + 0.1 * grown;
        } else if (stage === BroodStage.Pupa) {
          long = 0.44;
          wide = 0.25;
        }
        long = Math.max(long, smallest);
        wide = Math.max(wide, smallest * 0.8);
        // Each lies at its own angle, fixed by where it was laid.
        const tilt = (item.x * 12.9898 + item.y * 78.233) % Math.PI;
        ctx.moveTo(item.x + Math.cos(tilt) * long, item.y + Math.sin(tilt) * long);
        ctx.ellipse(item.x, item.y, long, wide, tilt, 0, Math.PI * 2);
      }
      ctx.fillStyle = BROOD_COLOR[stage];
      ctx.fill();
      if (outlined) {
        ctx.lineWidth = Math.max(0.04, 0.6 * px);
        ctx.strokeStyle = BROOD_OUTLINE;
        ctx.stroke();
      }
    }
  }

  /** The queen: a worker's shape, much bigger and with a swollen abdomen. */
  private drawQueen(camera: Camera, queen: Queen, px: number): void {
    const { ctx } = this;
    const color = queen.alive ? QUEEN_COLOR : DEAD_COLOR;

    // Zoomed out she is only a few pixels long, so a ring helps to find her.
    if (camera.zoom < DETAIL_MIN_ZOOM) {
      ctx.beginPath();
      ctx.arc(queen.x, queen.y, 1.9, 0, Math.PI * 2);
      ctx.lineWidth = 1.2 * px;
      ctx.strokeStyle = queen.alive ? QUEEN_RING : DEAD_COLOR;
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(queen.x, queen.y);
    ctx.rotate(queen.heading);
    ctx.scale(QUEEN_SCALE, QUEEN_SCALE);

    ctx.beginPath();
    for (let leg = 0; leg < 3; leg++) {
      const root = 0.02 + leg * 0.15;
      const reach = (leg - 1) * 0.26;
      ctx.moveTo(root, 0);
      ctx.lineTo(root + reach, -0.5);
      ctx.moveTo(root, 0);
      ctx.lineTo(root + reach, 0.5);
    }
    ctx.moveTo(0.68, -0.05);
    ctx.lineTo(0.96, -0.22);
    ctx.moveTo(0.68, 0.05);
    ctx.lineTo(0.96, 0.22);
    ctx.lineWidth = 0.07;
    ctx.strokeStyle = color;
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(-0.5, 0, 0.56, 0.34, 0, 0, Math.PI * 2);
    ctx.moveTo(0.43, 0);
    ctx.ellipse(0.17, 0, 0.26, 0.18, 0, 0, Math.PI * 2);
    ctx.moveTo(0.76, 0);
    ctx.ellipse(0.58, 0, 0.18, 0.17, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawAnts(camera: Camera, scene: Scene, px: number): void {
    const { ctx } = this;
    const { sim, layer, alpha } = scene;
    const ants = sim.colony.ants;

    // Only ants inside the view (plus a small margin) are drawn.
    const topLeft = camera.screenToWorld(0, 0);
    const bottomRight = camera.screenToWorld(camera.viewWidth, camera.viewHeight);
    const x0 = topLeft.x - 2;
    const y0 = topLeft.y - 2;
    const x1 = bottomRight.x + 2;
    const y1 = bottomRight.y + 2;
    const visible = (ant: Ant, x: number, y: number): boolean =>
      ant.layer === layer && x >= x0 && x <= x1 && y >= y0 && y <= y1;

    if (camera.zoom >= DETAIL_MIN_ZOOM) {
      const stride = sim.tick + alpha;
      for (const ant of ants) {
        const x = ant.prevX + (ant.x - ant.prevX) * alpha;
        const y = ant.prevY + (ant.y - ant.prevY) * alpha;
        if (visible(ant, x, y)) this.drawDetailedAnt(ant, x, y, stride);
      }
      return;
    }

    // Zoomed out: every ant is a short dash along its heading, stroked in one go.
    const half = 0.55;
    ctx.beginPath();
    for (const ant of ants) {
      const x = ant.prevX + (ant.x - ant.prevX) * alpha;
      const y = ant.prevY + (ant.y - ant.prevY) * alpha;
      if (!visible(ant, x, y)) continue;
      const dx = Math.cos(ant.heading) * half;
      const dy = Math.sin(ant.heading) * half;
      ctx.moveTo(x - dx, y - dy);
      ctx.lineTo(x + dx, y + dy);
    }
    ctx.lineWidth = Math.max(0.6, 1.7 * px);
    ctx.lineCap = 'round';
    ctx.strokeStyle = ANT_COLOR;
    ctx.stroke();
    ctx.lineCap = 'butt';

    // Loads being carried, as a dot at the head.
    const dot = Math.max(0.6, 1.8 * px);
    for (const cargo of [Cargo.Food, Cargo.Soil] as const) {
      ctx.fillStyle = CARGO_COLOR[cargo];
      for (const ant of ants) {
        if (ant.cargo !== cargo) continue;
        const x = ant.prevX + (ant.x - ant.prevX) * alpha;
        const y = ant.prevY + (ant.y - ant.prevY) * alpha;
        if (!visible(ant, x, y)) continue;
        ctx.fillRect(
          x + Math.cos(ant.heading) * (half + 0.2) - dot / 2,
          y + Math.sin(ant.heading) * (half + 0.2) - dot / 2,
          dot,
          dot,
        );
      }
    }
  }

  /** An ant about 1.7 cells long, facing along +x before rotation. */
  private drawDetailedAnt(ant: Ant, x: number, y: number, stride: number): void {
    const { ctx } = this;
    const digging = ant.state === AntState.Digging;
    const moving = digging || ant.x !== ant.prevX || ant.y !== ant.prevY;
    const swing = moving ? Math.sin(stride * 0.9 + ant.id) * 0.1 : 0;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ant.heading);
    // A digging ant rocks back and forth against the soil face.
    if (digging) ctx.translate(Math.sin(stride * 0.7 + ant.id) * 0.1, 0);

    // Legs: three pairs, alternate legs swinging in opposite directions.
    ctx.beginPath();
    for (let leg = 0; leg < 3; leg++) {
      const root = -0.1 + leg * 0.15;
      const reach = (leg - 1) * 0.28;
      const shift = leg % 2 === 0 ? swing : -swing;
      ctx.moveTo(root, 0);
      ctx.lineTo(root + reach + shift, -0.52);
      ctx.moveTo(root, 0);
      ctx.lineTo(root + reach - shift, 0.52);
    }
    // Antennae.
    ctx.moveTo(0.55, -0.05);
    ctx.lineTo(0.86, -0.24);
    ctx.moveTo(0.55, 0.05);
    ctx.lineTo(0.86, 0.24);
    ctx.lineWidth = 0.07;
    ctx.strokeStyle = ANT_COLOR;
    ctx.stroke();

    // Body: abdomen, thorax, head.
    ctx.fillStyle = ANT_COLOR;
    ctx.beginPath();
    ctx.ellipse(-0.5, 0, 0.36, 0.25, 0, 0, Math.PI * 2);
    ctx.moveTo(0.28, 0);
    ctx.ellipse(0.02, 0, 0.26, 0.16, 0, 0, Math.PI * 2);
    ctx.moveTo(0.64, 0);
    ctx.ellipse(0.45, 0, 0.19, 0.18, 0, 0, Math.PI * 2);
    ctx.fill();

    if (ant.cargo !== Cargo.None) {
      ctx.fillStyle = CARGO_COLOR[ant.cargo];
      ctx.beginPath();
      ctx.arc(0.8, 0, 0.21, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  /** A ring around each entrance so the nest is easy to find when zoomed out. */
  private drawEntranceMarkers(camera: Camera, world: World, layer: Layer, px: number): void {
    const alpha = Math.min(1, Math.max(0, (12 - camera.zoom) / 6));
    if (alpha <= 0) return;
    const { ctx } = this;
    ctx.lineWidth = 1.5 * px;
    ctx.strokeStyle =
      layer === Layer.Surface ? `rgba(255, 236, 170, ${alpha * 0.9})` : `rgba(255, 244, 210, ${alpha * 0.8})`;
    const radius = Math.max(2.6, 10 * px);
    for (const entrance of world.entrances) {
      ctx.beginPath();
      ctx.arc(entrance.x + 0.5, entrance.y + 0.5, radius, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  private drawGrid(camera: Camera, world: World, px: number): void {
    const { ctx } = this;
    const topLeft = camera.screenToWorld(0, 0);
    const bottomRight = camera.screenToWorld(camera.viewWidth, camera.viewHeight);
    const x0 = Math.max(0, Math.floor(topLeft.x));
    const y0 = Math.max(0, Math.floor(topLeft.y));
    const x1 = Math.min(world.width, Math.ceil(bottomRight.x));
    const y1 = Math.min(world.height, Math.ceil(bottomRight.y));

    ctx.beginPath();
    for (let x = x0; x <= x1; x++) {
      ctx.moveTo(x, y0);
      ctx.lineTo(x, y1);
    }
    for (let y = y0; y <= y1; y++) {
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
    }
    ctx.lineWidth = px;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.12)';
    ctx.stroke();
  }

  /** Repaints a layer's terrain image from the world's cells. */
  private bake(world: World, layer: Layer): void {
    const { width, height } = world;
    const cells = world.cells[layer];
    const shade = world.shade[layer];
    const palette = PALETTE[layer];
    const target = get2d(this.baked[layer]);
    const image = target.createImageData(width, height);
    const data = image.data;

    const isOpen = (x: number, y: number): boolean =>
      world.inBounds(x, y) && CELL_INFO[cells[world.index(x, y)] as Cell].walkable;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = world.index(x, y);
        const cell = cells[i] as Cell;
        const swatch = palette[cell];
        const drift = (shade[i] / 255 - 0.5) * 2 * swatch.variance;

        let light = 1;
        if (layer === Layer.Underground && !CELL_INFO[cell].walkable) {
          if (isOpen(x - 1, y) || isOpen(x + 1, y) || isOpen(x, y - 1) || isOpen(x, y + 1)) light = WALL_SHADE;
        }

        const o = i * 4;
        data[o] = (swatch.color[0] + drift) * light;
        data[o + 1] = (swatch.color[1] + drift) * light;
        data[o + 2] = (swatch.color[2] + drift) * light;
        data[o + 3] = 255;
      }
    }

    target.putImageData(image, 0, 0);
    this.bakedRevision[layer] = world.revision[layer];
  }
}

const CARGO_COLOR: Record<Cargo, string> = {
  [Cargo.None]: 'transparent',
  [Cargo.Food]: cssColor(FOOD_COLOR),
  [Cargo.Soil]: cssColor(SOIL_COLOR),
};

function cssColor(rgb: readonly [number, number, number]): string {
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

/** A fixed pseudo-random number in 0..1 for an index and a channel. */
function scatter(index: number, channel: number): number {
  const value = Math.sin(index * 12.9898 + channel * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

/** Like %, but never negative. */
function wrap(value: number, size: number): number {
  return ((value % size) + size) % size;
}

function get2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D is not available in this browser.');
  return ctx;
}
