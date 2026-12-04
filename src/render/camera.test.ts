import { describe, expect, it } from 'vitest';
import { Camera } from './camera';

function makeCamera(): Camera {
  const camera = new Camera(320, 200);
  camera.setViewport(1280, 720);
  camera.fit(1);
  return camera;
}

describe('Camera', () => {
  it('fits the whole world inside the view', () => {
    const camera = makeCamera();
    expect(camera.zoom).toBeCloseTo(3.6); // limited by height: 720 / 200
    const topLeft = camera.worldToScreen(0, 0);
    const bottomRight = camera.worldToScreen(320, 200);
    expect(topLeft.x).toBeGreaterThanOrEqual(0);
    expect(topLeft.y).toBeCloseTo(0);
    expect(bottomRight.x).toBeLessThanOrEqual(1280);
    expect(bottomRight.y).toBeCloseTo(720);
  });

  it('converts screen to world and back', () => {
    const camera = makeCamera();
    camera.zoomAt(300, 200, 2.5);
    camera.panBy(-40, 25);
    const world = camera.screenToWorld(417, 233);
    const screen = camera.worldToScreen(world.x, world.y);
    expect(screen.x).toBeCloseTo(417);
    expect(screen.y).toBeCloseTo(233);
  });

  it('keeps the point under the cursor fixed while zooming', () => {
    const camera = makeCamera();
    const before = camera.screenToWorld(900, 500);
    camera.zoomAt(900, 500, 3);
    const after = camera.screenToWorld(900, 500);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
    expect(camera.zoom).toBeCloseTo(10.8);
  });

  it('moves the world with the drag', () => {
    const camera = makeCamera();
    const grabbed = camera.screenToWorld(640, 360);
    camera.panBy(50, -30);
    const now = camera.worldToScreen(grabbed.x, grabbed.y);
    expect(now.x).toBeCloseTo(690);
    expect(now.y).toBeCloseTo(330);
  });

  it('limits zoom and keeps the view centre on the map', () => {
    const camera = makeCamera();
    camera.zoomAt(640, 360, 1e6);
    expect(camera.zoom).toBe(camera.maxZoom);
    camera.zoomAt(640, 360, 1e-9);
    expect(camera.zoom).toBeCloseTo(camera.minZoom);
    camera.panBy(1e7, 1e7);
    expect(camera.x).toBe(0);
    expect(camera.y).toBe(0);
    camera.panBy(-1e9, -1e9);
    expect(camera.x).toBe(320);
    expect(camera.y).toBe(200);
  });
});
