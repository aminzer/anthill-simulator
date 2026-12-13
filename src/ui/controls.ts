import { SPEEDS } from '../config';
import type { Layer } from '../sim/world';
import { n, t } from '../i18n';

/** What a click on the map does: look at a creature, drop food, put down a boulder, take one away or let a spider loose. */
export type Tool = 'inspect' | 'food' | 'rock' | 'clear' | 'spider';

/** How long a message stays on screen. */
const TOAST_MS = 3200;

export interface ControlHandlers {
  togglePause(): void;
  openMenu(): void;
  /** Straight to the choice of language. */
  openLanguage(): void;
  setTool(tool: Tool): void;
  toggleGuide(): void;
  toggleCharts(): void;
  toggleRain(): void;
  setSpeed(index: number): void;
  setLayer(layer: Layer): void;
  toggleFoodTrail(): void;
  toggleHomeTrail(): void;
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
  private readonly speedKeys: HTMLElement[] = [];
  private paused = false;
  private readonly layerButtons: HTMLButtonElement[];
  private readonly toolButtons: HTMLButtonElement[];
  private readonly guideButton = el<HTMLButtonElement>('btn-guide');
  private readonly chartsButton = el<HTMLButtonElement>('btn-charts');
  private readonly rainButton = el<HTMLButtonElement>('btn-rain');
  private raining = false;
  private readonly toastBox = el('toast');
  private toastTimer = 0;
  private readonly foodTrailButton = el<HTMLButtonElement>('btn-food-trail');
  private readonly homeTrailButton = el<HTMLButtonElement>('btn-home-trail');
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
    el('btn-menu').addEventListener('click', () => handlers.openMenu());
    el('btn-language').addEventListener('click', () => handlers.openLanguage());

    const speedList = el('speed-menu');
    SPEEDS.forEach((speed, index) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.setAttribute('role', 'menuitemradio');
      const key = document.createElement('small');
      this.speedKeys.push(key);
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

    this.foodTrailButton.addEventListener('click', () => handlers.toggleFoodTrail());
    this.homeTrailButton.addEventListener('click', () => handlers.toggleHomeTrail());

    el('btn-fit').addEventListener('click', () => handlers.fit());

    // A mouse click should not leave focus on a button, or Space would press it again instead of pausing.
    document.querySelector('.bar')?.addEventListener('click', (event) => {
      const button = event.target instanceof Element ? event.target.closest('button') : null;
      if (event instanceof MouseEvent && event.detail > 0 && button) button.blur();
    });

    this.localize();
  }

  /**
   * Puts the words that are written once into the language in force. Everything else here
   * is written afresh each time its figures are shown.
   */
  localize(): void {
    this.speedKeys.forEach((key, index) => setText(key, t().controls.speedKey(index + 1)));
    this.setPaused(this.paused);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    // The icon is swapped in the stylesheet; here only the words that go with it.
    const words = t().controls;
    this.pauseButton.title = paused ? words.resumeHint : words.pauseHint;
    this.pauseButton.setAttribute('aria-label', paused ? words.resume : words.pause);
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

  /** Closes the list of speeds if it is open. Returns whether it was. */
  closeSpeedMenu(): boolean {
    const open = this.speedMenu.isOpen;
    this.speedMenu.set(false);
    return open;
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
    const { count, colony: words } = t();
    const young = c.eggs + c.larvae + c.pupae;

    setText(
      this.colony,
      [
        count.ants(c.workers),
        count.eggs(c.eggs),
        count.larvae(c.larvae),
        count.pupae(c.pupae),
        words.statusFood(c.foodStored),
      ].join(' · '),
    );

    const queen = c.queen;
    let alert = '';
    if (queen) {
      const state = !queen.alive
        ? words.queenDead
        : queen.energy < QUEEN_STARVING_BELOW
          ? words.queenStarving
          : queen.hungry
            ? words.queenHungry
            : words.queenFed;
      setRow(rows.queen, state, words.eggsLaid(queen.eggsLaid));
      const share = queen.alive ? Math.max(0, Math.min(1, queen.energy)) : 0;
      this.queenMeter.style.width = `${Math.round(share * 100)}%`;
      this.queenMeter.classList.toggle('low', share < QUEEN_STARVING_BELOW);
      if (!queen.alive) alert = c.workers + young === 0 ? words.alertColonyDead : words.alertQueenDead;
    } else {
      setRow(rows.queen, words.none, '');
      this.queenMeter.style.width = '0%';
    }
    const spider = c.spider;
    if (alert === '' && spider && !spider.leaving) alert = words.alertSpider;
    setText(this.alert, alert);
    this.alert.hidden = alert === '';

    setRow(rows.workers, n(c.workers), words.workersDetail(c.outside, c.digging, c.nursing));
    setText(this.eggs, n(c.eggs));
    setText(this.larvae, n(c.larvae));
    setText(this.pupae, n(c.pupae));
    setRow(rows.food, words.foodStored(c.foodStored), words.foodOnMap(c.foodOnMap));
    setRow(rows.nest, count.cells(c.nestArea), count.chambers(c.chambers));
    setRow(rows.born, n(c.born), c.broodLost > 0 ? words.larvaeStarved(c.broodLost) : '');
    setRow(
      rows.died,
      n(c.diedOfAge + c.starved + c.killed),
      words.diedDetail(c.diedOfAge, c.starved, c.killed),
    );
    setRow(
      rows.spiders,
      !spider
        ? words.none
        : spider.leaving
          ? words.spiderLeaving
          : words.spiderHunting(Math.round(spider.health * 100)),
      c.spidersKilled > 0 ? words.spidersDefeated(c.spidersKilled) : '',
    );
  }

  /** Says what time of day it is and what the weather is doing. */
  setSky(sky: SkySnapshot): void {
    const words = t().controls;
    const phase = sky.night ? words.night : sky.light >= 1 ? words.day : sky.timeOfDay < 0.5 ? words.dawn : words.dusk;
    setText(this.sky, `${phase}, ${sky.raining ? words.rain : words.clear}`);
  }

  setClock(day: number, clock: string, tick: number): void {
    setText(this.clock, t().time.dayClock(day, clock));
    setText(this.tick, t().controls.tick(tick));
  }

  setPerf(fps: number, ticksPerSecond: number): void {
    setText(this.perf, t().controls.perf(Math.round(fps), Math.round(ticksPerSecond)));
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
