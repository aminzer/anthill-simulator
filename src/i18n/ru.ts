import { GUIDE_RU } from './guide.ru';
import { pluralRu } from './plural';
import type { Strings } from './strings';

const LOCALE = 'ru-RU';

/** A whole number with Russian digit grouping: 12 345. */
function num(value: number): string {
  return value.toLocaleString(LOCALE);
}

/** The number followed by the matching word form: "1 яйцо", "3 яйца", "12 яиц". */
function count(value: number, one: string, few: string, many: string): string {
  return `${num(value)} ${pluralRu(value, one, few, many)}`;
}

const ants = (value: number): string => count(value, 'муравей', 'муравья', 'муравьёв');
const eggs = (value: number): string => count(value, 'яйцо', 'яйца', 'яиц');
const cells = (value: number): string => count(value, 'клетка', 'клетки', 'клеток');

export const ru: Strings = {
  locale: LOCALE,
  pageTitle: 'Симулятор муравейника',

  html: {
    canvasLabel: 'Карта муравейника',
    toolbarLabel: 'Управление симуляцией',
    menu: 'Меню',
    menuHint: 'Меню: новая симуляция, сохранить, загрузить, настройки (Esc)',
    brand: 'Муравейник',
    speed: 'Скорость',
    speedHint: 'Скорость (клавиши 1–5; Shift + > — быстрее, Shift + < — медленнее)',
    layer: 'Слой',
    layerHint: 'Переключить слой (Tab или L)',
    surface: 'Поверхность',
    underground: 'Под землёй',
    trails: 'Следы',
    foodTrail: 'К еде',
    foodTrailHint: 'Показать запах, ведущий к еде (T)',
    homeTrail: 'Домой',
    homeTrailHint: 'Показать запах, ведущий домой (H)',
    click: 'Щелчок',
    clickLabel: 'Что делает щелчок по карте',
    inspect: 'Осмотр',
    inspectHint: 'Щелчок по муравью показывает, чем он занят (I)',
    food: 'Еда',
    foodHint: 'Щелчок по земле бросает еду (E)',
    rock: 'Камень',
    rockHint: 'Щелчок по земле кладёт камень, который муравьям придётся обходить (R)',
    clearRock: 'Убрать камень',
    clearRockHint: 'Щелчок по камню убирает его (X)',
    spider: 'Паук',
    spiderHint: 'Щелчок по земле выпускает туда паука (P)',
    weather: 'Погода',
    rain: 'Дождь',
    rainHint: 'Включить или выключить дождь. Кнопка подсвечена, пока дождь идёт',
    fit: 'Вся карта',
    fitHint: 'Показать всю карту (F)',
    charts: 'Графики',
    chartsHint: 'Как менялись население и запасы еды (C)',
    guide: 'Справочник',
    guideHint: 'Как всё устроено и как это бывает в природе (G)',
    colony: 'Колония',
    queen: 'Королева',
    workers: 'Рабочие',
    eggs: 'Яйца',
    larvae: 'Личинки',
    pupae: 'Куколки',
    nest: 'Гнездо',
    born: 'Родилось',
    died: 'Погибло',
    spiders: 'Пауки',
    inspector: 'Осмотр',
    back: 'Назад',
    backHint: 'Назад (Esc)',
    closeMenu: 'Закрыть меню',
    resume: 'Продолжить',
    newSimulation: 'Новая симуляция',
    save: 'Сохранить',
    load: 'Загрузить',
    settings: 'Настройки',
    language: 'Язык',
    languageHint: 'Язык интерфейса',
    pausedNote: 'Пока меню открыто, симуляция стоит на паузе.',
    newMap: 'Новая карта',
    newMapDetail: 'Случайная карта, с первого дня',
    sameMap: 'Та же карта',
    sameMapDetail: 'Эта же карта, с первого дня',
    replaceNote: 'Текущая симуляция будет заменена. Чтобы не потерять колонию, сначала сохраните её.',
    savesLabel: 'Сохранения в браузере',
    noSaves: 'Сохранений в этом браузере пока нет.',
    openFile: 'Открыть файл сохранения…',
    openFileDetail: 'Продолжить симуляцию из скачанного файла',
    savesNote:
      'Сохранения лежат в этом браузере и пропадут, если очистить его данные. Любое можно скачать файлом — про запас или чтобы открыть на другом компьютере.',
    help: 'Тяните, чтобы двигать карту · колесо — масштаб · щелчок по муравью — осмотр · Tab — сменить слой · G — справочник · C — графики · Esc — меню',
  },

  count: {
    ants,
    eggs,
    larvae: (value) => count(value, 'личинка', 'личинки', 'личинок'),
    pupae: (value) => count(value, 'куколка', 'куколки', 'куколок'),
    cells,
    chambers: (value) => count(value, 'камера', 'камеры', 'камер'),
  },

  time: {
    dayClock: (day, clock) => `День ${day} · ${clock}`,
    day: (day) => `День ${day}`,
    moment: (day, clock) => `день ${day}, ${clock}`,
    span: (hours, minutes) =>
      hours === 0 ? `${minutes} мин` : minutes === 0 ? `${hours} ч` : `${hours} ч ${minutes} мин`,
  },

  controls: {
    pause: 'Пауза',
    pauseHint: 'Пауза (Пробел)',
    resume: 'Продолжить',
    resumeHint: 'Продолжить (Пробел)',
    speedKey: (key) => `клавиша ${key}`,
    tick: (tick) => `тик ${tick}`,
    perf: (framesPerSecond, ticksPerSecond) => `${framesPerSecond} кадр/с · ${ticksPerSecond} тик/с`,
    night: 'Ночь',
    day: 'День',
    dawn: 'Рассвет',
    dusk: 'Сумерки',
    rain: 'дождь',
    clear: 'ясно',
  },

  colony: {
    queenDead: 'Мертва',
    queenStarving: 'Голодает',
    queenHungry: 'Голодна',
    queenFed: 'Сыта',
    none: 'Нет',
    eggsLaid: (value) => `отложено яиц: ${num(value)}`,
    alertColonyDead: 'Колония вымерла.',
    alertQueenDead: 'Королева погибла. Новых яиц не будет, и колония постепенно угаснет.',
    alertSpider: 'Паук охотится на муравьёв.',
    workersDetail: (outside, digging, nursing) =>
      `снаружи: ${num(outside)} · копают: ${num(digging)} · кормят: ${num(nursing)}`,
    foodStored: (amount) => `${num(amount)} в запасе`,
    foodOnMap: (amount) => `${num(amount)} на карте`,
    statusFood: (amount) => `запас еды: ${num(amount)}`,
    larvaeStarved: (value) => `личинок погибло от голода: ${num(value)}`,
    diedDetail: (ofAge, ofHunger, bySpiders) =>
      `от старости: ${num(ofAge)} · от голода: ${num(ofHunger)} · от пауков: ${num(bySpiders)}`,
    spiderLeaving: 'Уходит',
    spiderHunting: (percent) => `Охотится, силы ${percent}%`,
    spidersDefeated: (value) => `побеждено: ${num(value)}`,
  },

  toasts: {
    surfaceOnly: 'Этот инструмент работает только на поверхности',
    rockBlocked: 'Здесь камень положить нельзя',
    noRock: 'Здесь нет камня',
    spidersSheltering: 'Ночью и в дождь пауки не охотятся',
    spidersEnough: 'Пауков уже достаточно',
    spiderBlocked: 'Здесь пауку не пройти',
    saved: (moment) => `Сохранено: ${moment}`,
    saveNoRoom: 'Не удалось сохранить: в браузере нет места. Удалите ненужные сохранения',
    saveMissing: 'Это сохранение не найдено',
    saveDownloaded: 'Файл сохранения скачан',
    saveDeleted: 'Сохранение удалено',
    notSaveFile: 'Не удалось открыть: это не файл сохранения',
    opened: (moment) => `Симуляция открыта: ${moment}`,
    saveBroken: 'Не удалось открыть: это не сохранение муравейника или оно повреждено',
  },

  saves: {
    title: (day, clock, workers) => `День ${day}, ${clock} · ${ants(workers)}`,
    savedAt: (when) => `Сохранено ${when}`,
    loadHint: 'Продолжить с этого сохранения',
    downloadHint: 'Скачать сохранение файлом',
    deleteHint: 'Удалить сохранение',
    deleteQuestion: 'Удалить?',
    deleteConfirmHint: 'Нажмите ещё раз, чтобы удалить',
  },

  menu: {
    main: 'Меню',
    newSimulation: 'Новая симуляция',
    load: 'Загрузить',
    settings: 'Настройки',
  },

  hover: {
    queen: 'Королева',
    queenDead: 'Королева, мертва',
    soilDigging: 'Грунт, идёт раскопка',
    soilPlanned: 'Грунт, намечен к раскопке',
    chamberFood: (amount) => `Камера, еды: ${num(amount)}`,
    spider: (percent) => `Паук, силы ${percent}%`,
    food: (units) => `Еда, ${count(units, 'единица', 'единицы', 'единиц')}`,
  },

  cells: [
    'Трава',
    'Голая земля',
    'Песок',
    'Камень',
    'Вода',
    'Грунт',
    'Туннель',
    'Камера',
    'Вход в гнездо',
    'Насыпь муравейника',
  ],

  inspector: {
    closeHint: 'Закрыть (Esc)',
    closeLabel: 'Закрыть карточку',
    follow: 'Следить камерой',
    more: (chapter) => `Подробнее: «${chapter}»`,
    percent: (value) => `${value} %`,
    remaining: (span) => `осталось ${span}`,

    labels: {
      energy: 'Энергия',
      age: 'Возраст',
      carrying: 'Несёт',
      where: 'Где',
      laid: 'Отложила',
      growth: 'Рост',
      development: 'Развитие',
      unfed: 'Без еды',
      fedFor: 'Сыта ещё',
      strength: 'Силы',
      eaten: 'Съел',
    },

    ant: {
      title: (id) => `Рабочий № ${num(id)}`,
      young: 'Молодой рабочий — трудится внутри гнезда',
      forager: 'Фуражир — добывает еду снаружи',
      hungry: ' — голоден',
      age: (age, lifespan) =>
        `${age.toLocaleString(LOCALE, { maximumFractionDigits: 1 })} из ${lifespan.toLocaleString(LOCALE, { maximumFractionDigits: 1 })} дн.`,
      ageless: 'не стареет',
      cargoFood: 'еду',
      cargoSoil: 'комочек грунта',
      cargoNone: 'ничего',
      onSurface: 'на поверхности',
      underground: 'под землёй',
      diedOfAge: {
        state: 'Умер от старости',
        why: 'Рабочие живут от 5,5 до 8 игровых дней. На смену приходят новые, которых выращивает колония.',
      },
      starved: {
        state: 'Погиб от голода',
        why: 'Энергия кончилась раньше, чем он успел поесть. Так бывает, когда в кладовых пусто, а еда далеко.',
      },
      caught: {
        state: 'Пойман пауком',
        why: 'Паук хватает ближайшего муравья раз в несколько секунд. Отбиться можно только толпой.',
      },
      states: [
        'Отдыхает',
        'Выходит из гнезда',
        'Ищет еду',
        'Возвращается',
        'Несёт в кладовую',
        'Разгружается',
        'Идёт копать',
        'Копает',
        'Выносит грунт',
        'Высыпает грунт',
        'Идёт поесть',
        'Берёт еду для кормления',
        'Кормит',
        'Сражается',
      ],
      carryingFoodHome: 'Несёт еду домой',
      returningEmpty: 'Возвращается налегке',
      toChamber: 'Идёт в камеру',
      why: {
        resting:
          'Когда отдохнёт, выберет дело по порядку: поесть, если голоден; покормить королеву или личинку; копать. Если ничего этого не нужно, молодой останется ждать, а фуражир пойдёт за едой — но не ночью и не в дождь.',
        leaving: 'Идёт к выходу, чтобы искать еду на поверхности.',
        searching:
          'Идёт туда, где сильнее запах следа «к еде». Если следа нет — блуждает наугад. За собой оставляет след «домой».',
        returningWithFood: 'По пути метит дорогу следом «к еде» — по нему к этой еде придут другие муравьи.',
        returningEmpty:
          'Идёт домой без добычи: долго ничего не нашёл, проголодался, стемнело, пошёл дождь или только что вынес грунт.',
        storing: 'Несёт еду в одну из камер, где колония хранит запасы.',
        toChamber: 'Дел пока нет — идёт в камеру отдохнуть.',
        unloading: 'Кладёт ношу в камере и устраивается на отдых.',
        toDig: 'Колонии стало тесно, и она наметила новые ходы. Муравей идёт к ближайшему месту раскопок.',
        digging: 'Выкапывает клетку грунта. Потом вынесет комочек наружу.',
        hauling: 'Несёт выкопанный грунт к выходу из гнезда.',
        dumping: 'Несёт грунт на край насыпи и бросит его там. Так у входа растёт холмик.',
        eating: 'Проголодался и идёт в кладовую. Одна единица еды восстанавливает 40 % энергии.',
        fetching: 'Идёт в кладовую за едой для голодной королевы или личинки.',
        feeding: 'Несёт еду тому, кто голоден. Королеву кормят первой, затем ту личинку, которая ждёт дольше всех.',
        fighting: 'Нападает на паука. Каждый муравей рядом с пауком понемногу отнимает у него силы.',
      },
    },

    movement: {
      target: 'Как идёт: прямо к цели.',
      arrived: 'Как идёт: уже на месте.',
      route: (steps) =>
        `Как идёт: кратчайшим путём, шаг за шагом туда, где до цели ближе. Осталось ${cells(steps)}.`,
      sensors: (scent, left, ahead, right, decision) =>
        `Датчики запаха ${scent}: слева ${left}, прямо ${ahead}, справа ${right}. ${decision}`,
      scentFood: '«к еде»',
      scentHome: '«домой»',
      noScent: 'Запаха нет — блуждает наугад.',
      turnsLeft: 'Слева сильнее — поворачивает налево.',
      turnsRight: 'Справа сильнее — поворачивает направо.',
      keepsCourse: 'Прямо не слабее — держит курс.',
      blocked: 'преграда',
      food: 'еда',
      nothing: 'нет',
    },

    queen: {
      title: 'Королева',
      role: 'Единственная в колонии откладывает яйца',
      dead: 'Мертва',
      hungry: 'Голодна — ждёт, когда покормят',
      fed: 'Сыта',
      whyAlive:
        'Сама за едой не ходит — её кормят рабочие. Откладывает яйцо, когда сыта, в детской камере есть место и в кладовых хватает еды на каждого рабочего. Колонией она не управляет.',
      whyDead:
        'Королева умерла от голода. Новых яиц не будет, и колония угаснет, когда состарятся последние рабочие.',
    },

    egg: {
      title: 'Яйцо',
      role: 'Первая стадия развития',
      state: 'Созревает',
      why: 'Яйцо не нужно кормить. Через 2 игровых часа из него выйдет личинка.',
    },
    larva: {
      title: 'Личинка',
      role: 'Вторая стадия: растёт, пока её кормят',
      hungryServed: 'Голодна — еду уже несут',
      hungryWaiting: 'Голодна — ждёт еду',
      fed: 'Накормлена и растёт',
      why: 'Сама есть не может — её кормят рабочие. Одной порции хватает на треть роста. Голодная личинка не растёт, а если не кормить её около 10 игровых часов — погибает.',
      starved: {
        state: 'Погибла от голода',
        why: 'Её слишком долго не кормили. Так бывает, когда в кладовых пусто или не хватает рабочих в гнезде.',
      },
    },
    pupa: {
      title: 'Куколка',
      role: 'Третья стадия: превращается во взрослого муравья',
      state: 'Превращается',
      why: 'Куколка не ест и не двигается. Через 3 игровых часа из неё выйдет новый рабочий.',
      hatched: {
        state: 'Из куколки вышел рабочий',
        why: 'Новый рабочий первые полтора дня проведёт в гнезде, а потом начнёт ходить за едой.',
      },
    },

    spider: {
      title: 'Паук',
      role: 'Хищник: охотится на муравьёв на поверхности',
      hunting: 'Охотится',
      leaving: 'Уходит',
      whyAlive:
        'Идёт к ближайшему муравью и хватает его, когда тот окажется рядом. Уйдёт, когда наестся, устанет ждать или когда стемнеет либо пойдёт дождь.',
      defeated: {
        state: 'Побеждён муравьями',
        why: 'Муравьи одолели его числом. То, что от него осталось, стало едой для колонии.',
      },
      gone: {
        state: 'Ушёл',
        why: 'Паук ушёл сам: наелся, устал ждать или его прогнали ночь либо дождь.',
      },
      eaten: (eaten, appetite) => `${num(eaten)} из ${num(appetite)}`,
    },
  },

  charts: {
    title: 'Графики',
    closeHint: 'Закрыть (C)',
    closeLabel: 'Закрыть графики',
    population: 'Население',
    workers: 'Рабочие',
    young: 'Яйца, личинки и куколки',
    food: 'Еда',
    stores: 'В кладовых',
    onMap: 'На поверхности',
  },

  guide: {
    title: 'Справочник',
    closeHint: 'Закрыть (Esc)',
    closeLabel: 'Закрыть справочник',
    topics: GUIDE_RU,
  },
};
