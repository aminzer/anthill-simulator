import { TICKS_PER_DAY } from '../config';
import { t } from '../i18n';
import { AntState, Cargo, Fate, type Ant } from '../sim/ant';
import { BroodStage, type Brood, type Queen } from '../sim/colony';
import type { Movement, Selection, SensorReading } from '../sim/inspect';
import {
  ANT_MAX_ENERGY,
  EGG_TICKS,
  HUNGRY_BELOW,
  LARVA_STARVES_AFTER,
  LARVA_TICKS,
  PUPA_TICKS,
  QUEEN_MAX_ENERGY,
  SPIDER_APPETITE,
  SPIDER_HEALTH,
  YOUNG_AGE,
} from '../sim/params';
import type { Spider } from '../sim/spiders';
import { Layer } from '../sim/world';
import { topicTitle } from './guide';

export interface InspectorHandlers {
  close(): void;
  setFollow(on: boolean): void;
  openGuide(topicId: string): void;
}

/** A measured value shown as a bar with a caption, e.g. energy or age. */
interface Vital {
  label: string;
  text: string;
  /** How full the bar is, 0..1. Left out for a value with no bar. */
  share?: number;
  low?: boolean;
}

/** What the card says about the selected creature. */
interface Card {
  title: string;
  /** A line under the title: who this is. */
  role: string;
  /** What it is doing right now. */
  state: string;
  /** Why, and by what rule. */
  why: string;
  /** How it is choosing its next step, read off the same sensors it uses. */
  how: string;
  vitals: Vital[];
  /** The guide chapter that explains more. */
  topic: string;
  /** Whether following it with the camera makes sense. */
  moves: boolean;
}

const TICKS_PER_HOUR = TICKS_PER_DAY / 24;

/** The card that explains whatever the user clicked on. */
export class Inspector {
  private readonly root: HTMLElement;
  private readonly title = document.createElement('h2');
  private readonly role = document.createElement('p');
  private readonly state = document.createElement('p');
  private readonly why = document.createElement('p');
  private readonly how = document.createElement('p');
  private readonly vitals = document.createElement('dl');
  private readonly followRow = document.createElement('label');
  private readonly followBox = document.createElement('input');
  private readonly followText = document.createTextNode('');
  private readonly closeButton = document.createElement('button');
  private readonly more = document.createElement('button');
  private topic = '';

  constructor(root: HTMLElement, handlers: InspectorHandlers) {
    this.root = root;

    const header = document.createElement('header');
    this.closeButton.type = 'button';
    this.closeButton.className = 'close';
    this.closeButton.textContent = '×';
    this.closeButton.addEventListener('click', () => handlers.close());
    header.append(this.title, this.closeButton);

    this.role.className = 'role';
    this.state.className = 'state';
    this.why.className = 'why';
    this.how.className = 'how';

    this.followBox.type = 'checkbox';
    this.followBox.addEventListener('change', () => handlers.setFollow(this.followBox.checked));
    this.followRow.className = 'follow';
    this.followRow.append(this.followBox, this.followText);

    this.more.type = 'button';
    this.more.className = 'more';
    this.more.addEventListener('click', () => handlers.openGuide(this.topic));

    root.append(header, this.role, this.state, this.why, this.how, this.vitals, this.followRow, this.more);
    this.localize();
  }

  /** Puts the card's fixed words into the language in force. What it says of a creature follows when it is next shown. */
  localize(): void {
    const words = t().inspector;
    this.closeButton.title = words.closeHint;
    this.closeButton.setAttribute('aria-label', words.closeLabel);
    this.followText.data = words.follow;
  }

  setFollow(on: boolean): void {
    this.followBox.checked = on;
  }

  /** Shows the card for a selection, or hides it when there is none. */
  show(selection: Selection | null, movement: Movement | null): void {
    if (!selection) {
      this.root.hidden = true;
      return;
    }
    const card = describe(selection, movement);
    this.root.hidden = false;
    setText(this.title, card.title);
    setText(this.role, card.role);
    setText(this.state, card.state);
    setText(this.why, card.why);
    setText(this.how, card.how);
    this.how.hidden = card.how === '';
    this.followRow.hidden = !card.moves;
    this.topic = card.topic;
    setText(this.more, t().inspector.more(topicTitle(card.topic)));
    this.showVitals(card.vitals);
  }

  private showVitals(vitals: Vital[]): void {
    const rows = this.vitals;
    // Rebuilt only when the number of rows changes; otherwise the existing nodes are updated in place.
    if (rows.childElementCount !== vitals.length * 2) {
      rows.replaceChildren();
      for (let i = 0; i < vitals.length; i++) {
        const value = document.createElement('dd');
        const bar = document.createElement('i');
        bar.className = 'meter';
        bar.append(document.createElement('i'));
        value.append(bar, document.createElement('span'));
        rows.append(document.createElement('dt'), value);
      }
    }
    vitals.forEach((vital, i) => {
      const label = rows.children[i * 2] as HTMLElement;
      const value = rows.children[i * 2 + 1] as HTMLElement;
      const bar = value.children[0] as HTMLElement;
      const fill = bar.children[0] as HTMLElement;
      setText(label, vital.label);
      setText(value.children[1] as HTMLElement, vital.text);
      bar.hidden = vital.share === undefined;
      fill.style.width = `${Math.round(clamp(vital.share ?? 0) * 100)}%`;
      fill.classList.toggle('low', vital.low === true);
    });
  }
}

function describe(selection: Selection, movement: Movement | null): Card {
  switch (selection.kind) {
    case 'ant':
      return describeAnt(selection.ant, movement);
    case 'queen':
      return describeQueen(selection.queen);
    case 'brood':
      return describeBrood(selection.brood);
    case 'spider':
      return describeSpider(selection.spider);
  }
}

function describeAnt(ant: Ant, movement: Movement | null): Card {
  const { labels, ant: words } = t().inspector;
  const young = ant.age < YOUNG_AGE;
  const role = young ? words.young : words.forager;
  const energy = ant.energy / ANT_MAX_ENERGY;
  const hungry = ant.energy < HUNGRY_BELOW;
  const vitals: Vital[] = [
    { label: labels.energy, share: energy, low: hungry, text: `${percent(energy)}${hungry ? words.hungry : ''}` },
    Number.isFinite(ant.lifespan)
      ? {
          label: labels.age,
          share: ant.age / ant.lifespan,
          text: words.age(ant.age / TICKS_PER_DAY, ant.lifespan / TICKS_PER_DAY),
        }
      : { label: labels.age, text: words.ageless },
    {
      label: labels.carrying,
      text: ant.cargo === Cargo.Food ? words.cargoFood : ant.cargo === Cargo.Soil ? words.cargoSoil : words.cargoNone,
    },
    { label: labels.where, text: ant.layer === Layer.Surface ? words.onSurface : words.underground },
  ];

  if (ant.fate !== Fate.Alive) {
    const fate = ant.fate === Fate.OldAge ? words.diedOfAge : ant.fate === Fate.Hunger ? words.starved : words.caught;
    return {
      title: words.title(ant.id),
      role,
      state: fate.state,
      why: fate.why,
      how: '',
      vitals: vitals.slice(1, 2),
      topic: ant.fate === Fate.Spider ? 'enemies' : 'worker',
      moves: false,
    };
  }

  const [state, why, topic] = explainState(ant);
  return {
    title: words.title(ant.id),
    role,
    state,
    why,
    how: movement ? explainMovement(movement) : '',
    vitals,
    topic,
    moves: true,
  };
}

/** What the ant is doing, why, and which guide chapter says more. */
function explainState(ant: Ant): [state: string, why: string, topic: string] {
  const words = t().inspector.ant;
  const why = words.why;
  const name = words.states[ant.state];
  switch (ant.state) {
    case AntState.Resting:
      return [name, why.resting, 'worker'];
    case AntState.Leaving:
      return [name, why.leaving, 'movement'];
    case AntState.Searching:
      return [name, why.searching, 'foraging'];
    case AntState.Returning:
      return ant.cargo === Cargo.Food
        ? [words.carryingFoodHome, why.returningWithFood, 'foraging']
        : [words.returningEmpty, why.returningEmpty, 'foraging'];
    case AntState.Storing:
      return ant.cargo === Cargo.Food ? [name, why.storing, 'nest'] : [words.toChamber, why.toChamber, 'worker'];
    case AntState.Unloading:
      return [name, why.unloading, 'nest'];
    case AntState.ToDig:
      return [name, why.toDig, 'nest'];
    case AntState.Digging:
      return [name, why.digging, 'nest'];
    case AntState.Hauling:
      return [name, why.hauling, 'nest'];
    case AntState.Dumping:
      return [name, why.dumping, 'nest'];
    case AntState.Eating:
      return [name, why.eating, 'worker'];
    case AntState.Fetching:
      return [name, why.fetching, 'growth'];
    case AntState.Feeding:
      return [name, why.feeding, 'growth'];
    case AntState.Fighting:
      return [name, why.fighting, 'enemies'];
    default:
      return [name, '', 'worker'];
  }
}

function explainMovement(movement: Movement): string {
  const words = t().inspector.movement;
  switch (movement.kind) {
    case 'idle':
      return '';
    case 'target':
      return words.target;
    case 'route': {
      const steps = movement.cells.length;
      return steps === 0 ? words.arrived : words.route(steps);
    }
    case 'sensors': {
      const [left, ahead, right] = movement.readings;
      const anything = movement.readings.some((r) => r.food || r.scent > 0);
      const decision = !anything
        ? words.noScent
        : movement.chosen === 0
          ? words.turnsLeft
          : movement.chosen === 2
            ? words.turnsRight
            : words.keepsCourse;
      return words.sensors(
        movement.scent === 'food' ? words.scentFood : words.scentHome,
        reading(left),
        reading(ahead),
        reading(right),
        decision,
      );
    }
  }
}

function reading(sensor: SensorReading): string {
  const words = t().inspector.movement;
  if (sensor.blocked) return words.blocked;
  if (sensor.food) return words.food;
  if (sensor.scent <= 0) return words.nothing;
  return sensor.scent.toLocaleString(t().locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function describeQueen(queen: Queen): Card {
  const { labels, queen: words } = t().inspector;
  const energy = queen.energy / QUEEN_MAX_ENERGY;
  return {
    title: words.title,
    role: words.role,
    state: !queen.alive ? words.dead : queen.hungry ? words.hungry : words.fed,
    why: queen.alive ? words.whyAlive : words.whyDead,
    how: '',
    vitals: [
      { label: labels.energy, share: queen.alive ? energy : 0, low: energy < 0.2, text: queen.alive ? percent(energy) : '—' },
      { label: labels.laid, text: t().count.eggs(queen.eggsLaid) },
    ],
    topic: 'colony',
    moves: false,
  };
}

function describeBrood(item: Brood): Card {
  const { labels, egg, larva, pupa, remaining } = t().inspector;
  if (!item.alive) {
    // A pupa that is gone has become a worker; anything younger that is gone has starved.
    const grown = item.stage === BroodStage.Pupa;
    const outcome = grown ? pupa.hatched : larva.starved;
    return {
      title: grown ? pupa.title : larva.title,
      role: '',
      state: outcome.state,
      why: outcome.why,
      how: '',
      vitals: [],
      topic: 'growth',
      moves: false,
    };
  }
  if (item.stage === BroodStage.Egg) {
    return {
      title: egg.title,
      role: egg.role,
      state: egg.state,
      why: egg.why,
      how: '',
      vitals: [{ label: labels.development, share: item.age / EGG_TICKS, text: remaining(hours(EGG_TICKS - item.age)) }],
      topic: 'growth',
      moves: false,
    };
  }
  if (item.stage === BroodStage.Larva) {
    const hungry = item.hungry;
    return {
      title: larva.title,
      role: larva.role,
      state: hungry ? (item.reserved ? larva.hungryServed : larva.hungryWaiting) : larva.fed,
      why: larva.why,
      how: '',
      vitals: [
        { label: labels.growth, share: item.growth / LARVA_TICKS, text: percent(item.growth / LARVA_TICKS) },
        hungry
          ? { label: labels.unfed, share: item.hungryFor / LARVA_STARVES_AFTER, low: true, text: hours(item.hungryFor) }
          : { label: labels.fedFor, text: hours(item.fed) },
      ],
      topic: 'growth',
      moves: false,
    };
  }
  return {
    title: pupa.title,
    role: pupa.role,
    state: pupa.state,
    why: pupa.why,
    how: '',
    vitals: [{ label: labels.development, share: item.age / PUPA_TICKS, text: remaining(hours(PUPA_TICKS - item.age)) }],
    topic: 'growth',
    moves: false,
  };
}

function describeSpider(spider: Spider): Card {
  const { labels, spider: words } = t().inspector;
  const health = Math.max(0, spider.health / SPIDER_HEALTH);
  // One that is no longer on the map was either worn down by the ants or walked away.
  const outcome = spider.alive ? null : spider.health <= 0 ? words.defeated : words.gone;
  return {
    title: words.title,
    role: words.role,
    state: outcome ? outcome.state : spider.leaving > 0 ? words.leaving : words.hunting,
    why: outcome ? outcome.why : words.whyAlive,
    how: '',
    vitals: [
      { label: labels.strength, share: health, low: health < 0.35, text: percent(health) },
      { label: labels.eaten, text: words.eaten(spider.eaten, SPIDER_APPETITE) },
    ],
    topic: 'enemies',
    moves: spider.alive,
  };
}

function percent(share: number): string {
  return t().inspector.percent(Math.round(clamp(share) * 100));
}

/** A span of game time in words: "40 мин", "2 ч 30 мин". */
function hours(ticks: number): string {
  const minutes = Math.max(0, Math.round((ticks / TICKS_PER_HOUR) * 60));
  return t().time.span(Math.floor(minutes / 60), minutes % 60);
}

function clamp(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}
