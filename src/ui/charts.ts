import type { History, SeriesName } from '../sim/history';
import { clockOf, dayOf, midnightBefore } from '../sim/simulation';
import { TICKS_PER_DAY } from '../config';
import { n, t, type Strings } from '../i18n';

const SVG = 'http://www.w3.org/2000/svg';

/** Drawing size in SVG units; the picture scales with the panel. */
const WIDTH = 520;
const HEIGHT = 132;
const LEFT = 44;
const RIGHT = 14;
const TOP = 10;
const BOTTOM = 22;
const PLOT_WIDTH = WIDTH - LEFT - RIGHT;
const PLOT_HEIGHT = HEIGHT - TOP - BOTTOM;
/** At most this many day labels along the bottom. */
const MAX_DAY_LABELS = 6;

/** Picks one of the charts' own words out of whichever language is in force. */
type Word = (words: Strings['charts']) => string;

interface SeriesSpec {
  key: SeriesName;
  name: Word;
  /** Checked with the palette validator against the panel's dark surface. */
  color: string;
}

interface PlotSpec {
  title: Word;
  series: SeriesSpec[];
}

/** Two charts, because people and food are counted on different scales. */
const PLOTS: PlotSpec[] = [
  {
    title: (words) => words.population,
    series: [
      { key: 'workers', name: (words) => words.workers, color: '#338ced' },
      { key: 'brood', name: (words) => words.young, color: '#e76624' },
    ],
  },
  {
    title: (words) => words.food,
    series: [
      { key: 'stores', name: (words) => words.stores, color: '#00a888' },
      { key: 'onMap', name: (words) => words.onMap, color: '#d28e05' },
    ],
  },
];

/** The panel of charts that shows how the colony has fared since the start of the run. */
export class Charts {
  private readonly root: HTMLElement;
  private readonly onToggle: (open: boolean) => void;
  private readonly plots: Plot[];
  private readonly title = document.createElement('h2');
  private readonly closeButton = document.createElement('button');
  /** What the charts were last drawn from, so an unchanged history is not drawn again. */
  private drawn = '';

  constructor(root: HTMLElement, onToggle: (open: boolean) => void) {
    this.root = root;
    this.onToggle = onToggle;

    const header = document.createElement('header');
    this.closeButton.type = 'button';
    this.closeButton.className = 'close';
    this.closeButton.textContent = '×';
    this.closeButton.addEventListener('click', () => this.close());
    header.append(this.title, this.closeButton);

    this.plots = PLOTS.map((spec) => new Plot(spec));
    root.append(header, ...this.plots.map((plot) => plot.element));
    this.localize();
  }

  /** Puts the titles and legends into the language in force. The figures follow at the next update. */
  localize(): void {
    const words = t().charts;
    this.title.textContent = words.title;
    this.closeButton.title = words.closeHint;
    this.closeButton.setAttribute('aria-label', words.closeLabel);
    for (const plot of this.plots) plot.localize();
    this.drawn = '';
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  open(): void {
    if (this.isOpen) return;
    this.root.hidden = false;
    this.drawn = '';
    this.onToggle(true);
  }

  close(): void {
    if (!this.isOpen) return;
    this.root.hidden = true;
    this.onToggle(false);
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  /** Redraws from the history if the panel is open and there is something new to show. */
  update(history: History): void {
    if (!this.isOpen) return;
    const last = history.length - 1;
    const key = `${history.length}:${history.every}:${history.ticks[last]}:${history.workers[last]}:${history.stores[last]}`;
    if (key === this.drawn) return;
    this.drawn = key;
    for (const plot of this.plots) plot.draw(history);
  }

  /** Forgets what was drawn, e.g. because a different world was loaded. */
  reset(): void {
    this.drawn = '';
  }
}

/** One chart: a title, a legend that carries the latest values, the lines, and a readout under the pointer. */
class Plot {
  readonly element = document.createElement('section');
  private readonly spec: PlotSpec;
  private readonly title = document.createElement('h3');
  private readonly legendNames: Text[] = [];
  private readonly legendValues: HTMLElement[] = [];
  private readonly svg = svg('svg');
  private readonly grid = svg('g');
  private readonly lines: SVGPathElement[] = [];
  private readonly ends: SVGCircleElement[] = [];
  private readonly crosshair = svg('line');
  private readonly marks: SVGCircleElement[] = [];
  private readonly tip = document.createElement('div');
  private history: History | null = null;
  /** The sample under the pointer, or -1. */
  private hover = -1;
  private t0 = 0;
  private t1 = 1;
  private top = 1;

  constructor(spec: PlotSpec) {
    this.spec = spec;
    this.element.className = 'plot';

    const head = document.createElement('div');
    head.className = 'plot-head';
    const legend = document.createElement('ul');
    legend.className = 'legend';
    for (const series of spec.series) {
      const item = document.createElement('li');
      const key = document.createElement('i');
      key.style.background = series.color;
      const name = document.createTextNode('');
      const value = document.createElement('b');
      this.legendNames.push(name);
      this.legendValues.push(value);
      item.append(key, name, value);
      legend.append(item);
    }
    head.append(this.title, legend);

    const frame = document.createElement('div');
    frame.className = 'plot-frame';
    this.svg.setAttribute('viewBox', `0 0 ${WIDTH} ${HEIGHT}`);
    this.svg.setAttribute('role', 'img');
    this.svg.append(this.grid);

    for (const series of spec.series) {
      const line = svg('path');
      line.setAttribute('class', 'line');
      line.setAttribute('stroke', series.color);
      this.lines.push(line);
      this.svg.append(line);
    }
    for (const series of spec.series) {
      const end = svg('circle');
      end.setAttribute('class', 'dot');
      end.setAttribute('r', '4');
      end.setAttribute('fill', series.color);
      this.ends.push(end);
      this.svg.append(end);
    }

    this.crosshair.setAttribute('class', 'crosshair');
    this.crosshair.setAttribute('y1', String(TOP));
    this.crosshair.setAttribute('y2', String(TOP + PLOT_HEIGHT));
    this.svg.append(this.crosshair);
    for (const series of spec.series) {
      const mark = svg('circle');
      mark.setAttribute('class', 'dot');
      mark.setAttribute('r', '4');
      mark.setAttribute('fill', series.color);
      this.marks.push(mark);
      this.svg.append(mark);
    }

    this.tip.className = 'tip';
    this.tip.hidden = true;
    frame.append(this.svg, this.tip);
    this.element.append(head, frame);

    frame.addEventListener('pointermove', (event) => this.point(event));
    frame.addEventListener('pointerleave', () => {
      this.hover = -1;
      this.showHover();
    });

    this.localize();
  }

  localize(): void {
    const words = t().charts;
    const names = this.spec.series.map((series) => series.name(words));
    this.title.textContent = this.spec.title(words);
    this.legendNames.forEach((node, index) => {
      node.data = names[index];
    });
    this.svg.setAttribute('aria-label', `${this.spec.title(words)}: ${names.join(', ')}`);
    this.showHover();
  }

  draw(history: History): void {
    this.history = history;
    const { ticks } = history;
    const last = ticks.length - 1;

    // Always at least a day wide, so the first hours do not stretch across the whole chart.
    this.t0 = ticks[0];
    this.t1 = Math.max(ticks[last], this.t0 + TICKS_PER_DAY);

    let peak = 0;
    for (const series of this.spec.series) for (const value of history[series.key]) if (value > peak) peak = value;
    const step = niceStep(Math.max(peak, 4) / 3);
    this.top = Math.ceil(Math.max(peak, 1) / step) * step;

    this.drawGrid(step);
    this.spec.series.forEach((series, index) => {
      const values = history[series.key];
      let path = '';
      for (let i = 0; i <= last; i++) path += `${i === 0 ? 'M' : 'L'}${this.x(ticks[i]).toFixed(1)} ${this.y(values[i]).toFixed(1)}`;
      this.lines[index].setAttribute('d', path);
      this.ends[index].setAttribute('cx', this.x(ticks[last]).toFixed(1));
      this.ends[index].setAttribute('cy', this.y(values[last]).toFixed(1));
      this.legendValues[index].textContent = n(values[last]);
    });

    if (this.hover > last) this.hover = -1;
    this.showHover();
  }

  private x(tick: number): number {
    return LEFT + ((tick - this.t0) / (this.t1 - this.t0)) * PLOT_WIDTH;
  }

  private y(value: number): number {
    return TOP + PLOT_HEIGHT - (value / this.top) * PLOT_HEIGHT;
  }

  private drawGrid(step: number): void {
    const parts: SVGElement[] = [];

    for (let value = 0; value <= this.top; value += step) {
      const y = this.y(value).toFixed(1);
      const rule = svg('line');
      rule.setAttribute('class', value === 0 ? 'baseline' : 'rule');
      rule.setAttribute('x1', String(LEFT));
      rule.setAttribute('x2', String(LEFT + PLOT_WIDTH));
      rule.setAttribute('y1', y);
      rule.setAttribute('y2', y);
      const label = svg('text');
      label.setAttribute('class', 'tick');
      label.setAttribute('x', String(LEFT - 6));
      label.setAttribute('y', y);
      label.setAttribute('text-anchor', 'end');
      label.setAttribute('dominant-baseline', 'middle');
      label.textContent = n(value);
      parts.push(rule, label);
    }

    // A mark at each midnight, and a label on as many of them as fit.
    const firstDay = dayOf(this.t0) + 1;
    const lastDay = dayOf(this.t1);
    const every = Math.max(1, Math.ceil((lastDay - firstDay + 1) / MAX_DAY_LABELS));
    for (let day = firstDay; day <= lastDay; day++) {
      const x = this.x(midnightBefore(day));
      const mark = svg('line');
      mark.setAttribute('class', 'baseline');
      mark.setAttribute('x1', x.toFixed(1));
      mark.setAttribute('x2', x.toFixed(1));
      mark.setAttribute('y1', String(TOP + PLOT_HEIGHT));
      mark.setAttribute('y2', String(TOP + PLOT_HEIGHT + 4));
      parts.push(mark);
      if ((day - firstDay) % every !== 0 || x > WIDTH - RIGHT - 34) continue;
      const label = svg('text');
      label.setAttribute('class', 'tick');
      label.setAttribute('x', (x + 3).toFixed(1));
      label.setAttribute('y', String(HEIGHT - 5));
      label.textContent = t().time.day(day);
      parts.push(label);
    }

    this.grid.replaceChildren(...parts);
  }

  /** Finds the sample nearest the pointer. */
  private point(event: PointerEvent): void {
    const history = this.history;
    if (!history) return;
    const box = this.svg.getBoundingClientRect();
    if (box.width === 0) return;
    const at = ((event.clientX - box.left) / box.width) * WIDTH;
    const tick = this.t0 + ((at - LEFT) / PLOT_WIDTH) * (this.t1 - this.t0);

    const { ticks } = history;
    let low = 0;
    let high = ticks.length - 1;
    while (high - low > 1) {
      const middle = (low + high) >> 1;
      if (ticks[middle] <= tick) low = middle;
      else high = middle;
    }
    this.hover = Math.abs(ticks[high] - tick) < Math.abs(ticks[low] - tick) ? high : low;
    this.showHover();
  }

  /** The line, dots and readout for the sample under the pointer. */
  private showHover(): void {
    const history = this.history;
    const index = this.hover;
    const on = history !== null && index >= 0;
    this.crosshair.style.display = on ? '' : 'none';
    for (const mark of this.marks) mark.style.display = on ? '' : 'none';
    this.tip.hidden = !on;
    if (!history || index < 0) return;

    const tick = history.ticks[index];
    const x = this.x(tick);
    this.crosshair.setAttribute('x1', x.toFixed(1));
    this.crosshair.setAttribute('x2', x.toFixed(1));

    const rows: HTMLElement[] = [];
    const when = document.createElement('div');
    when.className = 'tip-when';
    when.textContent = t().time.dayClock(dayOf(tick), clockOf(tick));
    rows.push(when);
    this.spec.series.forEach((series, i) => {
      const value = history[series.key][index];
      this.marks[i].setAttribute('cx', x.toFixed(1));
      this.marks[i].setAttribute('cy', this.y(value).toFixed(1));

      const row = document.createElement('div');
      const key = document.createElement('i');
      key.style.background = series.color;
      const amount = document.createElement('b');
      amount.textContent = n(value);
      row.append(key, document.createTextNode(series.name(t().charts)), amount);
      rows.push(row);
    });
    this.tip.replaceChildren(...rows);

    // Beside the line, on whichever side has room.
    const share = x / WIDTH;
    if (share < 0.6) {
      this.tip.style.left = `calc(${(share * 100).toFixed(2)}% + 10px)`;
      this.tip.style.right = '';
    } else {
      this.tip.style.left = '';
      this.tip.style.right = `calc(${((1 - share) * 100).toFixed(2)}% + 10px)`;
    }
  }
}

function svg<K extends keyof SVGElementTagNameMap>(name: K): SVGElementTagNameMap[K] {
  return document.createElementNS(SVG, name);
}

/** The round number (1, 2 or 5 times a power of ten) nearest above a rough step. */
export function niceStep(rough: number): number {
  const power = 10 ** Math.floor(Math.log10(Math.max(rough, 1)));
  const scaled = Math.max(rough, 1) / power;
  return (scaled <= 1 ? 1 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10) * power;
}
