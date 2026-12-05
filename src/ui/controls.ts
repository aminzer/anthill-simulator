import { SPEEDS } from '../config';
import type { Layer } from '../sim/world';
import { count, n } from './format';

/** What a click on the map does: look at a creature, drop food, put down a boulder, take one away or let a spider loose. */
export type Tool = 'inspect' | 'food' | 'rock' | 'clear' | 'spider';

/** How long a message stays on screen. */
const TOAST_MS = 3200;

export interface ControlHandlers {
  togglePause(): void;
  setTool(tool: Tool): void;
  toggleGuide(): void;
  toggleCharts(): void;
  toggleRain(): void;
  saveToBrowser(): void;
  loadFromBrowser(): void;
  saveToFile(): void;
  loadFromFile(file: File): void;
  setSpeed(index: number): void;
  setLayer(layer: Layer): void;
  toggleFoodTrail(): void;
  toggleHomeTrail(): void;
  generate(seedText: string): void;
  random(): void;
  fit(): void;
}

/** What the colony panel shows; a snapshot taken a couple of times a second. */
export interface ColonySnapshot {
  /** Null in a world without a queen. Energy is a fraction of her maximum. */
  queen: { alive: boolean; hungry: boolean; energy: number; eggsLaid: number } | null;
  workers: number;
  outside: number;
  digging: number;
  nursing: number;
  eggs: number;
  larvae: number;
  pupae: number;
  foodStored: number;
  foodOnMap: number;
  nestArea: number;
  chambers: number;
  born: number;
  diedOfAge: number;
  starved: number;
  broodLost: number;
  /** Ants caught by spiders. */
  killed: number;
  spidersKilled: number;
  /** The spider on the map, if there is one. Health is a fraction of its maximum. */
  spider: { health: number; leaving: boolean } | null;
}

/** Light and weather, for the status bar. */
export interface SkySnapshot {
  /** Fraction of the day elapsed, 0 at midnight. */
  timeOfDay: number;
  /** 0 in the dead of night, 1 in full daylight. */
  light: number;
  night: boolean;
  raining: boolean;
}

/** Below this share of her reserves the queen is close to death. */
const QUEEN_STARVING_BELOW = 0.2;

/** A button with a small menu that drops down under it. It closes on a click anywhere else. */
class Dropdown {
  private readonly button: HTMLButtonElement;
  private readonly menu: HTMLElement;

  constructor(button: HTMLButtonElement, menu: HTMLElement) {
    this.button = button;
    this.menu = menu;
    button.addEventListener('click', () => this.set(!this.isOpen));
    document.addEventListener('pointerdown', (event) => {
      const target = event.target;
      if (!this.isOpen || !(target instanceof Node)) return;
      if (!menu.contains(target) && !button.contains(target)) this.set(false);
    });
  }

  get isOpen(): boolean {
    return !this.menu.hasAttribute('hidden');
  }

  set(open: boolean): void {
    this.menu.hidden = !open;
    this.button.setAttribute('aria-expanded', String(open));
  }
}

/** The toolbar, HUD and colony panel. They only reflect state they are given and report what the user asked for. */
export class Controls {
  private readonly pauseButton = el<HTMLButtonElement>('btn-pause');
  private readonly speedButton = el<HTMLButtonElement>('btn-speed');
  private readonly speedMenu = new Dropdown(this.speedButton, el('speed-menu'));
  private readonly speedItems: HTMLButtonElement[] = [];
  private readonly layerButtons: HTMLButtonElement[];
  private readonly toolButtons: HTMLButtonElement[];
  private readonly guideButton = el<HTMLButtonElement>('btn-guide');
  private readonly chartsButton = el<HTMLButtonElement>('btn-charts');
  private readonly rainButton = el<HTMLButtonElement>('btn-rain');
  private raining = false;
  private readonly saveMenu = new Dropdown(el<HTMLButtonElement>('btn-save-menu'), el('save-menu'));
  private readonly loadBrowserButton = el<HTMLButtonElement>('btn-load-browser');
  private readonly saveSlot = el('save-slot');
  private readonly toastBox = el('toast');
  private toastTimer = 0;
  private readonly foodTrailButton = el<HTMLButtonElement>('btn-food-trail');
  private readonly homeTrailButton = el<HTMLButtonElement>('btn-home-trail');
  private readonly seedInput = el<HTMLInputElement>('seed');
  private readonly clock = el('hud-clock');
  private readonly sky = el('hud-sky');
  private readonly colony = el('hud-colony');
  private readonly tick = el('hud-tick');
  private readonly perf = el('hud-perf');
  private readonly cell = el('hud-cell');
  private readonly alert = el('col-alert');
  private readonly queenMeter = el('col-queen-meter');
  private readonly eggs = el('col-eggs');
  private readonly larvae = el('col-larvae');
  private readonly pupae = el('col-pupae');
  private readonly rows = {
    queen: row('col-queen'),
    workers: row('col-workers'),
    food: row('col-food'),
    nest: row('col-nest'),
    born: row('col-born'),
    died: row('col-died'),
    spiders: row('col-spiders'),
  };

  constructor(handlers: ControlHandlers) {
    this.pauseButton.addEventListener('click', () => handlers.togglePause());

    const speedList = el('speed-menu');
    SPEEDS.forEach((speed, index) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.setAttribute('role', 'menuitemradio');
      const key = document.createElement('small');
      key.textContent = `клавиша ${index + 1}`;
      item.append(`${speed}×`, key);
      item.addEventListener('click', () => {
        this.speedMenu.set(false);
        handlers.setSpeed(index);
      });
      speedList.append(item);
      this.speedItems.push(item);
    });

    this.layerButtons = Array.from(el('layer').querySelectorAll('button'));
    for (const button of this.layerButtons) {
      button.addEventListener('click', () => handlers.setLayer(Number(button.dataset.layer) as Layer));
    }

    this.toolButtons = Array.from(el('tool').querySelectorAll('button'));
    for (const button of this.toolButtons) {
      button.addEventListener('click', () => handlers.setTool(button.dataset.tool as Tool));
    }
    this.guideButton.addEventListener('click', () => handlers.toggleGuide());
    this.chartsButton.addEventListener('click', () => handlers.toggleCharts());
    this.rainButton.addEventListener('click', () => handlers.toggleRain());

    const choose = (id: string, action: () => void): void => {
      el(id).addEventListener('click', () => {
        this.saveMenu.set(false);
        action();
      });
    };
    const fileInput = el<HTMLInputElement>('save-file');
    choose('btn-save-browser', () => handlers.saveToBrowser());
    choose('btn-load-browser', () => handlers.loadFromBrowser());
    choose('btn-save-file', () => handlers.saveToFile());
    choose('btn-load-file', () => fileInput.click());
    fileInput.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      // Cleared so that picking the same file again still counts as a change.
      fileInput.value = '';
      if (file) handlers.loadFromFile(file);
    });

    this.foodTrailButton.addEventListener('click', () => handlers.toggleFoodTrail());
    this.homeTrailButton.addEventListener('click', () => handlers.toggleHomeTrail());

    el('btn-generate').addEventListener('click', () => handlers.generate(this.seedInput.value));
    el('btn-random').addEventListener('click', () => handlers.random());
    el('btn-fit').addEventListener('click', () => handlers.fit());

    // A mouse click should not leave focus on a button, or Space would press it again instead of pausing.
    document.querySelector('.bar')?.addEventListener('click', (event) => {
      const button = event.target instanceof Element ? event.target.closest('button') : null;
      if (event instanceof MouseEvent && event.detail > 0 && button) button.blur();
    });

    this.seedInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        handlers.generate(this.seedInput.value);
        this.seedInput.blur();
      }
    });
  }

  setPaused(paused: boolean): void {
    // The icon is swapped in the stylesheet; here only the words that go with it.
    const label = paused ? 'Продолжить' : 'Пауза';
    this.pauseButton.title = `${label} (Пробел)`;
    this.pauseButton.setAttribute('aria-label', label);
    this.pauseButton.setAttribute('aria-pressed', String(paused));
  }

  setSpeed(index: number): void {
    setText(this.speedButton, `${SPEEDS[index]}×`);
    this.speedItems.forEach((item, i) => item.setAttribute('aria-checked', String(i === index)));
  }

  /** Lights the rain button for as long as it rains, whoever started the shower. */
  setRaining(raining: boolean): void {
    if (raining === this.raining) return;
    this.raining = raining;
    this.rainButton.setAttribute('aria-pressed', String(raining));
  }

  setLayer(layer: Layer): void {
    for (const button of this.layerButtons) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.layer) === layer));
    }
  }

  setTool(tool: Tool): void {
    for (const button of this.toolButtons) button.setAttribute('aria-pressed', String(button.dataset.tool === tool));
  }

  setGuideOpen(open: boolean): void {
    this.guideButton.setAttribute('aria-pressed', String(open));
  }

  setChartsOpen(open: boolean): void {
    this.chartsButton.setAttribute('aria-pressed', String(open));
  }

  /** Closes whichever menu is open. Returns whether one was. */
  closeMenus(): boolean {
    const open = this.speedMenu.isOpen || this.saveMenu.isOpen;
    this.speedMenu.set(false);
    this.saveMenu.set(false);
    return open;
  }

  /** Says what the browser is keeping, e.g. "день 3, 14:20"; null when it keeps nothing. */
  setSaveSlot(summary: string | null): void {
    this.loadBrowserButton.disabled = summary === null;
    setText(this.saveSlot, summary ?? 'пока ничего не сохранено');
  }

  /** Shows a short message for a few seconds. */
  toast(text: string): void {
    this.toastBox.textContent = text;
    this.toastBox.hidden = false;
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastBox.hidden = true;
    }, TOAST_MS);
  }

  setTrails(food: boolean, home: boolean): void {
    this.foodTrailButton.setAttribute('aria-pressed', String(food));
    this.homeTrailButton.setAttribute('aria-pressed', String(home));
  }

  setColony(c: ColonySnapshot): void {
    const rows = this.rows;
    const brood = c.eggs + c.larvae + c.pupae;

    setText(
      this.colony,
      `${count(c.workers, 'муравей', 'муравья', 'муравьёв')} · ${count(c.eggs, 'яйцо', 'яйца', 'яиц')} · ` +
        `${count(c.larvae, 'личинка', 'личинки', 'личинок')} · ${count(c.pupae, 'куколка', 'куколки', 'куколок')} · ` +
        `запас еды: ${n(c.foodStored)}`,
    );

    const queen = c.queen;
    let alert = '';
    if (queen) {
      const state = !queen.alive
        ? 'Мертва'
        : queen.energy < QUEEN_STARVING_BELOW
          ? 'Голодает'
          : queen.hungry
            ? 'Голодна'
            : 'Сыта';
      setRow(rows.queen, state, `отложено яиц: ${n(queen.eggsLaid)}`);
      const share = queen.alive ? Math.max(0, Math.min(1, queen.energy)) : 0;
      this.queenMeter.style.width = `${Math.round(share * 100)}%`;
      this.queenMeter.classList.toggle('low', share < QUEEN_STARVING_BELOW);
      if (!queen.alive) {
        alert =
          c.workers + brood === 0
            ? 'Колония вымерла.'
            : 'Королева погибла. Новых яиц не будет, и колония постепенно угаснет.';
      }
    } else {
      setRow(rows.queen, 'Нет', '');
      this.queenMeter.style.width = '0%';
    }
    const spider = c.spider;
    if (alert === '' && spider && !spider.leaving) alert = 'Паук охотится на муравьёв.';
    setText(this.alert, alert);
    this.alert.hidden = alert === '';

    setRow(
      rows.workers,
      n(c.workers),
      `снаружи: ${n(c.outside)} · копают: ${n(c.digging)} · кормят: ${n(c.nursing)}`,
    );
    setText(this.eggs, n(c.eggs));
    setText(this.larvae, n(c.larvae));
    setText(this.pupae, n(c.pupae));
    setRow(rows.food, `${n(c.foodStored)} в запасе`, `${n(c.foodOnMap)} на карте`);
    setRow(
      rows.nest,
      count(c.nestArea, 'клетка', 'клетки', 'клеток'),
      count(c.chambers, 'камера', 'камеры', 'камер'),
    );
    setRow(rows.born, n(c.born), c.broodLost > 0 ? `личинок погибло от голода: ${n(c.broodLost)}` : '');
    setRow(
      rows.died,
      n(c.diedOfAge + c.starved + c.killed),
      `от старости: ${n(c.diedOfAge)} · от голода: ${n(c.starved)} · от пауков: ${n(c.killed)}`,
    );
    setRow(
      rows.spiders,
      !spider ? 'Нет' : spider.leaving ? 'Уходит' : `Охотится, силы ${Math.round(spider.health * 100)}%`,
      c.spidersKilled > 0 ? `побеждено: ${n(c.spidersKilled)}` : '',
    );
  }

  /** Says what time of day it is and what the weather is doing. */
  setSky(sky: SkySnapshot): void {
    const phase = sky.night ? 'Ночь' : sky.light >= 1 ? 'День' : sky.timeOfDay < 0.5 ? 'Рассвет' : 'Сумерки';
    setText(this.sky, `${phase}, ${sky.raining ? 'дождь' : 'ясно'}`);
  }

  setSeed(seed: number): void {
    this.seedInput.value = String(seed);
  }

  setClock(day: number, clock: string, tick: number): void {
    setText(this.clock, `День ${day} · ${clock}`);
    setText(this.tick, `тик ${n(tick)}`);
  }

  setPerf(fps: number, ticksPerSecond: number): void {
    setText(this.perf, `${Math.round(fps)} кадр/с · ${Math.round(ticksPerSecond)} тик/с`);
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

interface Row {
  value: HTMLElement;
  detail: HTMLElement;
}

/** A line of the colony panel: its headline value and the smaller text under it. */
function row(id: string): Row {
  return { value: el(id), detail: el(`${id}-detail`) };
}

function setRow(target: Row, value: string, detail: string): void {
  setText(target.value, value);
  setText(target.detail, detail);
}

function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}
