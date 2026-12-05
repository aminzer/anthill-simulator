import { SPEEDS } from '../config';
import type { Layer } from '../sim/world';

export interface ControlHandlers {
  togglePause(): void;
  setSpeed(index: number): void;
  setLayer(layer: Layer): void;
  toggleFoodTrail(): void;
  toggleHomeTrail(): void;
  generate(seedText: string): void;
  random(): void;
  fit(): void;
}

/** The toolbar and HUD. It only reflects state it is given and reports what the user asked for. */
export class Controls {
  private readonly pauseButton = el<HTMLButtonElement>('btn-pause');
  private readonly speedButtons: HTMLButtonElement[] = [];
  private readonly layerButtons: HTMLButtonElement[];
  private readonly foodTrailButton = el<HTMLButtonElement>('btn-food-trail');
  private readonly homeTrailButton = el<HTMLButtonElement>('btn-home-trail');
  private readonly seedInput = el<HTMLInputElement>('seed');
  private readonly clock = el('hud-clock');
  private readonly colony = el('hud-colony');
  private readonly tick = el('hud-tick');
  private readonly perf = el('hud-perf');
  private readonly cell = el('hud-cell');

  constructor(handlers: ControlHandlers) {
    this.pauseButton.addEventListener('click', () => handlers.togglePause());

    const speedGroup = el('speed');
    SPEEDS.forEach((speed, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = `${speed}×`;
      button.title = `Speed ${speed}× (key ${index + 1})`;
      button.addEventListener('click', () => handlers.setSpeed(index));
      speedGroup.append(button);
      this.speedButtons.push(button);
    });

    this.layerButtons = Array.from(el('layer').querySelectorAll('button'));
    for (const button of this.layerButtons) {
      button.addEventListener('click', () => handlers.setLayer(Number(button.dataset.layer) as Layer));
    }

    this.foodTrailButton.addEventListener('click', () => handlers.toggleFoodTrail());
    this.homeTrailButton.addEventListener('click', () => handlers.toggleHomeTrail());

    el('btn-generate').addEventListener('click', () => handlers.generate(this.seedInput.value));
    el('btn-random').addEventListener('click', () => handlers.random());
    el('btn-fit').addEventListener('click', () => handlers.fit());

    // A mouse click should not leave focus on a button, or Space would press it again instead of pausing.
    document.querySelector('.bar')?.addEventListener('click', (event) => {
      const target = event.target;
      if (event instanceof MouseEvent && event.detail > 0 && target instanceof HTMLButtonElement) target.blur();
    });

    this.seedInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        handlers.generate(this.seedInput.value);
        this.seedInput.blur();
      }
    });
  }

  setPaused(paused: boolean): void {
    this.pauseButton.textContent = paused ? 'Resume' : 'Pause';
    this.pauseButton.setAttribute('aria-pressed', String(paused));
  }

  setSpeed(index: number): void {
    this.speedButtons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === index)));
  }

  setLayer(layer: Layer): void {
    for (const button of this.layerButtons) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.layer) === layer));
    }
  }

  setTrails(food: boolean, home: boolean): void {
    this.foodTrailButton.setAttribute('aria-pressed', String(food));
    this.homeTrailButton.setAttribute('aria-pressed', String(home));
  }

  setColony(stats: {
    ants: number;
    outside: number;
    digging: number;
    foodStored: number;
    foodOnMap: number;
    nestArea: number;
    chambers: number;
  }): void {
    const n = (value: number): string => value.toLocaleString('en-US');
    setText(
      this.colony,
      `${n(stats.ants)} ants (${n(stats.outside)} out, ${n(stats.digging)} digging) · ` +
        `nest ${n(stats.nestArea)} cells, ${n(stats.chambers)} ${stats.chambers === 1 ? 'chamber' : 'chambers'} · ` +
        `food ${n(stats.foodStored)} stored, ${n(stats.foodOnMap)} on the map`,
    );
  }

  setSeed(seed: number): void {
    this.seedInput.value = String(seed);
  }

  setClock(day: number, clock: string, tick: number): void {
    setText(this.clock, `Day ${day} · ${clock}`);
    setText(this.tick, `tick ${tick.toLocaleString('en-US')}`);
  }

  setPerf(fps: number, ticksPerSecond: number): void {
    setText(this.perf, `${Math.round(fps)} fps · ${Math.round(ticksPerSecond)} ticks/s`);
  }

  setCell(text: string): void {
    setText(this.cell, text);
  }
}

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing element #${id}`);
  return found as T;
}

function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}
