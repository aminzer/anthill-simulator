import { TICKS_PER_DAY } from '../config';
import { ANT_STATE_NAMES, AntState, Cargo, Fate, type Ant } from '../sim/ant';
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
import { count, n } from './format';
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
  private readonly more = document.createElement('button');
  private topic = '';

  constructor(root: HTMLElement, handlers: InspectorHandlers) {
    this.root = root;

    const header = document.createElement('header');
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'close';
    close.title = 'Закрыть (Esc)';
    close.setAttribute('aria-label', 'Закрыть карточку');
    close.textContent = '×';
    close.addEventListener('click', () => handlers.close());
    header.append(this.title, close);

    this.role.className = 'role';
    this.state.className = 'state';
    this.why.className = 'why';
    this.how.className = 'how';

    this.followBox.type = 'checkbox';
    this.followBox.addEventListener('change', () => handlers.setFollow(this.followBox.checked));
    this.followRow.className = 'follow';
    this.followRow.append(this.followBox, 'Следить камерой');

    this.more.type = 'button';
    this.more.className = 'more';
    this.more.addEventListener('click', () => handlers.openGuide(this.topic));

    root.append(header, this.role, this.state, this.why, this.how, this.vitals, this.followRow, this.more);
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
    setText(this.more, `Подробнее: «${topicTitle(card.topic)}»`);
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
  const young = ant.age < YOUNG_AGE;
  const role = young ? 'Молодой рабочий — трудится внутри гнезда' : 'Фуражир — добывает еду снаружи';
  const energy = ant.energy / ANT_MAX_ENERGY;
  const vitals: Vital[] = [
    {
      label: 'Энергия',
      share: energy,
      low: ant.energy < HUNGRY_BELOW,
      text: `${percent(energy)}${ant.energy < HUNGRY_BELOW ? ' — голоден' : ''}`,
    },
    Number.isFinite(ant.lifespan)
      ? { label: 'Возраст', share: ant.age / ant.lifespan, text: `${days(ant.age)} из ${days(ant.lifespan)} дн.` }
      : { label: 'Возраст', text: 'не стареет' },
    { label: 'Несёт', text: ant.cargo === Cargo.Food ? 'еду' : ant.cargo === Cargo.Soil ? 'комочек грунта' : 'ничего' },
    { label: 'Где', text: ant.layer === Layer.Surface ? 'на поверхности' : 'под землёй' },
  ];

  if (ant.fate !== Fate.Alive) {
    const fate =
      ant.fate === Fate.OldAge ? 'Умер от старости' : ant.fate === Fate.Hunger ? 'Погиб от голода' : 'Пойман пауком';
    return {
      title: `Рабочий № ${n(ant.id)}`,
      role,
      state: fate,
      why: FATE_NOTES[ant.fate],
      how: '',
      vitals: vitals.slice(1, 2),
      topic: ant.fate === Fate.Spider ? 'enemies' : 'worker',
      moves: false,
    };
  }

  const [state, why, topic] = explainState(ant);
  return {
    title: `Рабочий № ${n(ant.id)}`,
    role,
    state,
    why,
    how: movement ? explainMovement(movement) : '',
    vitals,
    topic,
    moves: true,
  };
}

const FATE_NOTES: Record<number, string> = {
  [Fate.OldAge]: 'Рабочие живут от 5,5 до 8 игровых дней. На смену приходят новые, которых выращивает колония.',
  [Fate.Hunger]: 'Энергия кончилась раньше, чем он успел поесть. Так бывает, когда в кладовых пусто, а еда далеко.',
  [Fate.Spider]: 'Паук хватает ближайшего муравья раз в несколько секунд. Отбиться можно только толпой.',
};

/** What the ant is doing, why, and which guide chapter says more. */
function explainState(ant: Ant): [state: string, why: string, topic: string] {
  const name = ANT_STATE_NAMES[ant.state];
  switch (ant.state) {
    case AntState.Resting:
      return [
        name,
        'Когда отдохнёт, выберет дело по порядку: поесть, если голоден; покормить королеву или личинку; копать. Если ничего этого не нужно, молодой останется ждать, а фуражир пойдёт за едой — но не ночью и не в дождь.',
        'worker',
      ];
    case AntState.Leaving:
      return [name, 'Идёт к выходу, чтобы искать еду на поверхности.', 'movement'];
    case AntState.Searching:
      return [
        name,
        'Идёт туда, где сильнее запах следа «к еде». Если следа нет — блуждает наугад. За собой оставляет след «домой».',
        'foraging',
      ];
    case AntState.Returning:
      return ant.cargo === Cargo.Food
        ? [
            'Несёт еду домой',
            'По пути метит дорогу следом «к еде» — по нему к этой еде придут другие муравьи.',
            'foraging',
          ]
        : [
            'Возвращается налегке',
            'Идёт домой без добычи: долго ничего не нашёл, проголодался, стемнело, пошёл дождь или только что вынес грунт.',
            'foraging',
          ];
    case AntState.Storing:
      return ant.cargo === Cargo.Food
        ? [name, 'Несёт еду в одну из камер, где колония хранит запасы.', 'nest']
        : ['Идёт в камеру', 'Дел пока нет — идёт в камеру отдохнуть.', 'worker'];
    case AntState.Unloading:
      return [name, 'Кладёт ношу в камере и устраивается на отдых.', 'nest'];
    case AntState.ToDig:
      return [name, 'Колонии стало тесно, и она наметила новые ходы. Муравей идёт к ближайшему месту раскопок.', 'nest'];
    case AntState.Digging:
      return [name, 'Выкапывает клетку грунта. Потом вынесет комочек наружу.', 'nest'];
    case AntState.Hauling:
      return [name, 'Несёт выкопанный грунт к выходу из гнезда.', 'nest'];
    case AntState.Dumping:
      return [name, 'Несёт грунт на край насыпи и бросит его там. Так у входа растёт холмик.', 'nest'];
    case AntState.Eating:
      return [name, 'Проголодался и идёт в кладовую. Одна единица еды восстанавливает 40 % энергии.', 'worker'];
    case AntState.Fetching:
      return [name, 'Идёт в кладовую за едой для голодной королевы или личинки.', 'growth'];
    case AntState.Feeding:
      return [
        name,
        'Несёт еду тому, кто голоден. Королеву кормят первой, затем ту личинку, которая ждёт дольше всех.',
        'growth',
      ];
    case AntState.Fighting:
      return [name, 'Нападает на паука. Каждый муравей рядом с пауком понемногу отнимает у него силы.', 'enemies'];
    default:
      return [name, '', 'worker'];
  }
}

function explainMovement(movement: Movement): string {
  switch (movement.kind) {
    case 'idle':
      return '';
    case 'target':
      return 'Как идёт: прямо к цели.';
    case 'route': {
      const steps = movement.cells.length;
      if (steps === 0) return 'Как идёт: уже на месте.';
      return `Как идёт: кратчайшим путём, шаг за шагом туда, где до цели ближе. Осталось ${count(steps, 'клетка', 'клетки', 'клеток')}.`;
    }
    case 'sensors': {
      const [left, ahead, right] = movement.readings;
      const scent = movement.scent === 'food' ? '«к еде»' : '«домой»';
      const anything = movement.readings.some((r) => r.food || r.scent > 0);
      const decision = !anything
        ? 'Запаха нет — блуждает наугад.'
        : movement.chosen === 0
          ? 'Слева сильнее — поворачивает налево.'
          : movement.chosen === 2
            ? 'Справа сильнее — поворачивает направо.'
            : 'Прямо не слабее — держит курс.';
      return `Датчики запаха ${scent}: слева ${reading(left)}, прямо ${reading(ahead)}, справа ${reading(right)}. ${decision}`;
    }
  }
}

function reading(sensor: SensorReading): string {
  if (sensor.blocked) return 'преграда';
  if (sensor.food) return 'еда';
  if (sensor.scent <= 0) return 'нет';
  return sensor.scent.toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function describeQueen(queen: Queen): Card {
  const energy = queen.energy / QUEEN_MAX_ENERGY;
  return {
    title: 'Королева',
    role: 'Единственная в колонии откладывает яйца',
    state: !queen.alive ? 'Мертва' : queen.hungry ? 'Голодна — ждёт, когда покормят' : 'Сыта',
    why: queen.alive
      ? 'Сама за едой не ходит — её кормят рабочие. Откладывает яйцо, когда сыта, в детской камере есть место и в кладовых хватает еды на каждого рабочего. Колонией она не управляет.'
      : 'Королева умерла от голода. Новых яиц не будет, и колония угаснет, когда состарятся последние рабочие.',
    how: '',
    vitals: [
      { label: 'Энергия', share: queen.alive ? energy : 0, low: energy < 0.2, text: queen.alive ? percent(energy) : '—' },
      { label: 'Отложила', text: count(queen.eggsLaid, 'яйцо', 'яйца', 'яиц') },
    ],
    topic: 'colony',
    moves: false,
  };
}

function describeBrood(item: Brood): Card {
  if (!item.alive) {
    const grown = item.stage === BroodStage.Pupa;
    return {
      title: grown ? 'Куколка' : 'Личинка',
      role: '',
      state: grown ? 'Из куколки вышел рабочий' : 'Погибла от голода',
      why: grown
        ? 'Новый рабочий первые полтора дня проведёт в гнезде, а потом начнёт ходить за едой.'
        : 'Её слишком долго не кормили. Так бывает, когда в кладовых пусто или не хватает рабочих в гнезде.',
      how: '',
      vitals: [],
      topic: 'growth',
      moves: false,
    };
  }
  if (item.stage === BroodStage.Egg) {
    return {
      title: 'Яйцо',
      role: 'Первая стадия развития',
      state: 'Созревает',
      why: 'Яйцо не нужно кормить. Через 2 игровых часа из него выйдет личинка.',
      how: '',
      vitals: [{ label: 'Развитие', share: item.age / EGG_TICKS, text: `осталось ${hours(EGG_TICKS - item.age)}` }],
      topic: 'growth',
      moves: false,
    };
  }
  if (item.stage === BroodStage.Larva) {
    const hungry = item.hungry;
    return {
      title: 'Личинка',
      role: 'Вторая стадия: растёт, пока её кормят',
      state: hungry ? (item.reserved ? 'Голодна — еду уже несут' : 'Голодна — ждёт еду') : 'Накормлена и растёт',
      why: 'Сама есть не может — её кормят рабочие. Одной порции хватает на треть роста. Голодная личинка не растёт, а если не кормить её около 10 игровых часов — погибает.',
      how: '',
      vitals: [
        { label: 'Рост', share: item.growth / LARVA_TICKS, text: percent(item.growth / LARVA_TICKS) },
        hungry
          ? {
              label: 'Без еды',
              share: item.hungryFor / LARVA_STARVES_AFTER,
              low: true,
              text: hours(item.hungryFor),
            }
          : { label: 'Сыта ещё', text: hours(item.fed) },
      ],
      topic: 'growth',
      moves: false,
    };
  }
  return {
    title: 'Куколка',
    role: 'Третья стадия: превращается во взрослого муравья',
    state: 'Превращается',
    why: 'Куколка не ест и не двигается. Через 3 игровых часа из неё выйдет новый рабочий.',
    how: '',
    vitals: [{ label: 'Развитие', share: item.age / PUPA_TICKS, text: `осталось ${hours(PUPA_TICKS - item.age)}` }],
    topic: 'growth',
    moves: false,
  };
}

function describeSpider(spider: Spider): Card {
  const health = Math.max(0, spider.health / SPIDER_HEALTH);
  const state = !spider.alive
    ? spider.health <= 0
      ? 'Побеждён муравьями'
      : 'Ушёл'
    : spider.leaving > 0
      ? 'Уходит'
      : 'Охотится';
  const why = !spider.alive
    ? spider.health <= 0
      ? 'Муравьи одолели его числом. То, что от него осталось, стало едой для колонии.'
      : 'Паук ушёл сам: наелся, устал ждать или его прогнали ночь либо дождь.'
    : 'Идёт к ближайшему муравью и хватает его, когда тот окажется рядом. Уйдёт, когда наестся, устанет ждать или когда стемнеет либо пойдёт дождь.';
  return {
    title: 'Паук',
    role: 'Хищник: охотится на муравьёв на поверхности',
    state,
    why,
    how: '',
    vitals: [
      { label: 'Силы', share: health, low: health < 0.35, text: percent(health) },
      { label: 'Съел', text: `${n(spider.eaten)} из ${n(SPIDER_APPETITE)}` },
    ],
    topic: 'enemies',
    moves: spider.alive,
  };
}

function percent(share: number): string {
  return `${Math.round(clamp(share) * 100)} %`;
}

function days(ticks: number): string {
  return (ticks / TICKS_PER_DAY).toLocaleString('ru-RU', { maximumFractionDigits: 1 });
}

/** A span of game time in words: "40 мин", "2 ч 30 мин". */
function hours(ticks: number): string {
  const minutes = Math.max(0, Math.round((ticks / TICKS_PER_HOUR) * 60));
  if (minutes < 60) return `${minutes} мин`;
  const rest = minutes % 60;
  return rest === 0 ? `${Math.floor(minutes / 60)} ч` : `${Math.floor(minutes / 60)} ч ${rest} мин`;
}

function clamp(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}
