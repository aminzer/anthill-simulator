import type { Point } from '../sim/world';

const MAX_ZOOM = 48;

/**
 * Maps between world cells and screen pixels (CSS pixels).
 * (x, y) is the world point shown at the centre of the view; zoom is pixels per cell.
 */
export class Camera {
  x: number;
  y: number;
  zoom = 4;
  viewWidth = 1;
  viewHeight = 1;
  private readonly worldWidth: number;
  private readonly worldHeight: number;

  constructor(worldWidth: number, worldHeight: number) {
    this.worldWidth = worldWidth;
    this.worldHeight = worldHeight;
    this.x = worldWidth / 2;
    this.y = worldHeight / 2;
  }

  /** Zoom at which the whole world exactly fits the view. */
  get fitZoom(): number {
    return Math.min(this.viewWidth / this.worldWidth, this.viewHeight / this.worldHeight);
  }

  get minZoom(): number {
    return Math.min(this.fitZoom * 0.5, MAX_ZOOM);
  }

  get maxZoom(): number {
    return MAX_ZOOM;
  }

  setViewport(width: number, height: number): void {
    this.viewWidth = Math.max(1, width);
    this.viewHeight = Math.max(1, height);
    this.clamp();
  }

  /** Centres the world and zooms so all of it is visible. */
  fit(margin = 0.94): void {
    this.zoom = this.fitZoom * margin;
    this.x = this.worldWidth / 2;
    this.y = this.worldHeight / 2;
  }

  screenToWorld(sx: number, sy: number): Point {
    return {
      x: this.x + (sx - this.viewWidth / 2) / this.zoom,
      y: this.y + (sy - this.viewHeight / 2) / this.zoom,
    };
  }

  worldToScreen(wx: number, wy: number): Point {
    return {
      x: (wx - this.x) * this.zoom + this.viewWidth / 2,
      y: (wy - this.y) * this.zoom + this.viewHeight / 2,
    };
  }

  /** Moves the view by a drag of (dx, dy) screen pixels: the world follows the pointer. */
  panBy(dx: number, dy: number): void {
    this.x -= dx / this.zoom;
    this.y -= dy / this.zoom;
    this.clamp();
  }

  /** Zooms by a factor while keeping the world point under (sx, sy) in place. */
  zoomAt(sx: number, sy: number, factor: number): void {
    const before = this.screenToWorld(sx, sy);
    this.zoom = Math.min(this.maxZoom, Math.max(this.minZoom, this.zoom * factor));
    const after = this.screenToWorld(sx, sy);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
    this.clamp();
  }

  /** Keeps the centre of the view inside the world, so the map can never be lost off-screen. */
  private clamp(): void {
    this.x = Math.min(this.worldWidth, Math.max(0, this.x));
    this.y = Math.min(this.worldHeight, Math.max(0, this.y));
  }
}
