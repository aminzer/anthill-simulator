import { SPEEDS } from '../config';
import type { Camera } from '../render/camera';
import type { Point } from '../sim/world';
import type { Tool } from './controls';

export interface InputHandlers {
  togglePause(): void;
  setSpeed(index: number): void;
  /** One step up (+1) or down (-1) the list of speeds. */
  changeSpeed(by: number): void;
  toggleLayer(): void;
  fit(): void;
  toggleFoodTrail(): void;
  toggleHomeTrail(): void;
  setTool(tool: Tool): void;
  toggleGuide(): void;
  toggleCharts(): void;
  /** Escape: close whatever is open, or open the menu if nothing is. */
  dismiss(): void;
  /** True while a dialog covers the page; the keys that drive the map and the simulation then do nothing. */
  modal(): boolean;
  /** The user moved the view by dragging or with the keys. */
  panned(): void;
  /** A click on the map that was not a drag, as a point in world cells (with fractions). */
  click(point: Point): void;
  /** The cell under the pointer, or null when the pointer leaves the map view. */
  hover(cell: Point | null): void;
}

const PAN_KEYS: Record<string, readonly [number, number]> = {
  KeyW: [0, 1],
  ArrowUp: [0, 1],
  KeyS: [0, -1],
  ArrowDown: [0, -1],
  KeyA: [1, 0],
  ArrowLeft: [1, 0],
  KeyD: [-1, 0],
  ArrowRight: [-1, 0],
};
const KEY_PAN_SPEED = 700; // screen pixels per second
const KEY_ZOOM_STEP = 1.25;
/** A press that moves less than this many pixels counts as a click, not a drag. */
const CLICK_SLOP = 5;

/** Wires mouse, wheel and keyboard to the camera. Returns a per-frame update for held keys. */
export function attachInput(canvas: HTMLCanvasElement, camera: Camera, handlers: InputHandlers): (dtMs: number) => void {
  const held = new Set<string>();
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let downX = 0;
  let downY = 0;
  let travelled = 0;
  let downButton = 0;

  const local = (event: MouseEvent): Point => {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const reportHover = (event: MouseEvent): void => {
    const p = local(event);
    const world = camera.screenToWorld(p.x, p.y);
    handlers.hover({ x: Math.floor(world.x), y: Math.floor(world.y) });
  };

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 && event.button !== 1) return;
    dragging = true;
    downButton = event.button;
    lastX = downX = event.clientX;
    lastY = downY = event.clientY;
    travelled = 0;
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add('dragging');
  });

  canvas.addEventListener('pointermove', (event) => {
    if (dragging) {
      travelled = Math.max(travelled, Math.hypot(event.clientX - downX, event.clientY - downY));
      if (travelled >= CLICK_SLOP) handlers.panned();
      camera.panBy(event.clientX - lastX, event.clientY - lastY);
      lastX = event.clientX;
      lastY = event.clientY;
    }
    reportHover(event);
  });

  const endDrag = (event: PointerEvent): void => {
    if (!dragging) return;
    dragging = false;
    canvas.classList.remove('dragging');
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
  };
  canvas.addEventListener('pointerup', (event) => {
    const wasClick = dragging && downButton === 0 && travelled < CLICK_SLOP;
    endDrag(event);
    if (!wasClick) return;
    const p = local(event);
    handlers.click(camera.screenToWorld(p.x, p.y));
  });
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('pointerleave', () => {
    if (!dragging) handlers.hover(null);
  });

  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      // Line-mode wheels report small numbers; trackpad pinch arrives as ctrl+wheel with fine deltas.
      const delta = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? event.deltaY * 16 : event.deltaY;
      const sensitivity = event.ctrlKey ? 0.01 : 0.0015;
      const p = local(event);
      camera.zoomAt(p.x, p.y, Math.exp(-delta * sensitivity));
      reportHover(event);
    },
    { passive: false },
  );

  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    // Escape works from anywhere, a text field included.
    if (event.code === 'Escape') {
      handlers.dismiss();
      event.preventDefault();
      return;
    }
    if (handlers.modal() || isTyping(event)) return;

    if (event.code in PAN_KEYS) {
      held.add(event.code);
      event.preventDefault();
      return;
    }

    // Tab switches layer from the map, but still moves focus once you are inside the toolbar.
    if (event.code === 'Tab' && (event.shiftKey || inToolbar(event))) return;

    switch (event.code) {
      case 'Space':
        handlers.togglePause();
        break;
      case 'Tab':
      case 'KeyL':
        handlers.toggleLayer();
        break;
      case 'KeyF':
        handlers.fit();
        break;
      case 'KeyT':
        handlers.toggleFoodTrail();
        break;
      case 'KeyH':
        handlers.toggleHomeTrail();
        break;
      case 'KeyI':
        handlers.setTool('inspect');
        break;
      case 'KeyE':
        handlers.setTool('food');
        break;
      case 'KeyR':
        handlers.setTool('rock');
        break;
      case 'KeyX':
        handlers.setTool('clear');
        break;
      case 'KeyP':
        handlers.setTool('spider');
        break;
      case 'KeyG':
        handlers.toggleGuide();
        break;
      case 'KeyC':
        handlers.toggleCharts();
        break;
      // The keys that carry < and >, as in a video player. Read by position, so any keyboard layout will do.
      case 'Period':
        handlers.changeSpeed(1);
        break;
      case 'Comma':
        handlers.changeSpeed(-1);
        break;
      case 'Equal':
      case 'NumpadAdd':
        camera.zoomAt(camera.viewWidth / 2, camera.viewHeight / 2, KEY_ZOOM_STEP);
        break;
      case 'Minus':
      case 'NumpadSubtract':
        camera.zoomAt(camera.viewWidth / 2, camera.viewHeight / 2, 1 / KEY_ZOOM_STEP);
        break;
      default: {
        const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code);
        const index = digit ? Number(digit[1]) - 1 : -1;
        if (index < 0 || index >= SPEEDS.length) return;
        handlers.setSpeed(index);
      }
    }
    event.preventDefault();
  });

  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  return (dtMs) => {
    if (held.size === 0) return;
    let dx = 0;
    let dy = 0;
    for (const code of held) {
      const direction = PAN_KEYS[code];
      if (!direction) continue;
      dx += direction[0];
      dy += direction[1];
    }
    const distance = (KEY_PAN_SPEED * dtMs) / 1000;
    camera.panBy(dx * distance, dy * distance);
    if (dx !== 0 || dy !== 0) handlers.panned();
  };
}

function inToolbar(event: KeyboardEvent): boolean {
  return event.target instanceof HTMLElement && event.target.closest('.bar') !== null;
}

/** True when a key press belongs to a text field or a focused button rather than the map. */
function isTyping(event: KeyboardEvent): boolean {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target.isContentEditable) {
    return true;
  }
  // Let Space/Enter activate a focused button instead of also pausing.
  return target instanceof HTMLButtonElement && (event.code === 'Space' || event.code === 'Enter');
}
