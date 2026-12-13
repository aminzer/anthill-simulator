/** The languages the interface speaks. */
export type Language = 'ru' | 'en';

/**
 * A piece of a guide chapter: a paragraph about real ants, or a tip — something to try in the
 * simulator, or a word on where the simulator is simpler than the real thing.
 */
export type Passage = string | { tip: string };

/** One chapter of the built-in guide. It is about how real ants live; the simulator comes in only as tips. */
export interface Topic {
  id: string;
  title: string;
  body: Passage[];
}

/**
 * The texts that sit in the page itself. The markup names each one by its key here:
 * data-i18n for the words inside an element, data-i18n-title for its tooltip and
 * data-i18n-label for what a screen reader calls it.
 */
export interface HtmlStrings {
  canvasLabel: string;
  toolbarLabel: string;
  menu: string;
  menuHint: string;
  brand: string;
  speed: string;
  speedHint: string;
  layer: string;
  layerHint: string;
  surface: string;
  underground: string;
  trails: string;
  foodTrail: string;
  foodTrailHint: string;
  homeTrail: string;
  homeTrailHint: string;
  click: string;
  clickLabel: string;
  inspect: string;
  inspectHint: string;
  food: string;
  foodHint: string;
  rock: string;
  rockHint: string;
  clearRock: string;
  clearRockHint: string;
  spider: string;
  spiderHint: string;
  weather: string;
  rain: string;
  rainHint: string;
  fit: string;
  fitHint: string;
  charts: string;
  chartsHint: string;
  guide: string;
  guideHint: string;
  colony: string;
  queen: string;
  workers: string;
  eggs: string;
  larvae: string;
  pupae: string;
  nest: string;
  born: string;
  died: string;
  spiders: string;
  inspector: string;
  back: string;
  backHint: string;
  closeMenu: string;
  resume: string;
  newSimulation: string;
  save: string;
  load: string;
  settings: string;
  language: string;
  languageHint: string;
  pausedNote: string;
  newMap: string;
  newMapDetail: string;
  sameMap: string;
  sameMapDetail: string;
  replaceNote: string;
  savesLabel: string;
  noSaves: string;
  openFile: string;
  openFileDetail: string;
  savesNote: string;
  help: string;
}

/** Why an ant is doing what it is doing, one explanation for each thing it can be found doing. */
export interface AntReasons {
  resting: string;
  leaving: string;
  searching: string;
  returningWithFood: string;
  returningEmpty: string;
  storing: string;
  toChamber: string;
  unloading: string;
  toDig: string;
  digging: string;
  hauling: string;
  dumping: string;
  eating: string;
  fetching: string;
  feeding: string;
  fighting: string;
}

/** What became of something that is no longer there: in a word, and with the reason. */
export interface Outcome {
  state: string;
  why: string;
}

/** Everything the interface says in one language. Numbers are written the way that language writes them. */
export interface Strings {
  /** The locale numbers and dates are written in. */
  locale: string;
  pageTitle: string;
  html: HtmlStrings;

  /** A number with the word for what is counted, in the form that goes with the number: "5 муравьёв", "1 ant". */
  count: {
    ants(value: number): string;
    eggs(value: number): string;
    larvae(value: number): string;
    pupae(value: number): string;
    cells(value: number): string;
    chambers(value: number): string;
  };

  time: {
    /** "День 3 · 14:20" */
    dayClock(day: number, clock: string): string;
    /** "День 3" */
    day(day: number): string;
    /** "день 3, 14:20", for the middle of a sentence. */
    moment(day: number, clock: string): string;
    /** A span of game time: "40 мин", "2 ч", "2 ч 30 мин". */
    span(hours: number, minutes: number): string;
  };

  controls: {
    pause: string;
    pauseHint: string;
    resume: string;
    resumeHint: string;
    speedKey(key: number): string;
    tick(tick: number): string;
    perf(framesPerSecond: number, ticksPerSecond: number): string;
    night: string;
    day: string;
    dawn: string;
    dusk: string;
    rain: string;
    clear: string;
  };

  colony: {
    queenDead: string;
    queenStarving: string;
    queenHungry: string;
    queenFed: string;
    none: string;
    eggsLaid(count: number): string;
    alertColonyDead: string;
    alertQueenDead: string;
    alertSpider: string;
    workersDetail(outside: number, digging: number, nursing: number): string;
    foodStored(amount: number): string;
    foodOnMap(amount: number): string;
    /** The food in store as the status line puts it. */
    statusFood(amount: number): string;
    larvaeStarved(count: number): string;
    diedDetail(ofAge: number, ofHunger: number, bySpiders: number): string;
    spiderLeaving: string;
    spiderHunting(percent: number): string;
    spidersDefeated(count: number): string;
  };

  toasts: {
    surfaceOnly: string;
    rockBlocked: string;
    noRock: string;
    spidersSheltering: string;
    spidersEnough: string;
    spiderBlocked: string;
    saved(moment: string): string;
    saveNoRoom: string;
    saveMissing: string;
    saveDownloaded: string;
    saveDeleted: string;
    notSaveFile: string;
    opened(moment: string): string;
    saveBroken: string;
  };

  saves: {
    /** What a save holds: the moment of the run and how the colony stood. */
    title(day: number, clock: string, workers: number): string;
    /** When it was made; the moment of real time comes already written out. */
    savedAt(when: string): string;
    loadHint: string;
    downloadHint: string;
    deleteHint: string;
    deleteQuestion: string;
    deleteConfirmHint: string;
  };

  menu: {
    main: string;
    newSimulation: string;
    load: string;
    settings: string;
  };

  /** What is under the pointer, for the status line. */
  hover: {
    queen: string;
    queenDead: string;
    soilDigging: string;
    soilPlanned: string;
    chamberFood(amount: number): string;
    spider(percent: number): string;
    food(units: number): string;
  };

  /** What each kind of cell is called, indexed by Cell. */
  cells: readonly string[];

  inspector: {
    closeHint: string;
    closeLabel: string;
    follow: string;
    more(chapter: string): string;
    percent(value: number): string;
    /** "осталось 2 ч" */
    remaining(span: string): string;

    labels: {
      energy: string;
      age: string;
      carrying: string;
      where: string;
      laid: string;
      growth: string;
      development: string;
      unfed: string;
      fedFor: string;
      strength: string;
      eaten: string;
    };

    ant: {
      title(id: number): string;
      young: string;
      forager: string;
      /** Added after the energy figure of an ant that needs to eat. */
      hungry: string;
      age(age: number, lifespan: number): string;
      ageless: string;
      cargoFood: string;
      cargoSoil: string;
      cargoNone: string;
      onSurface: string;
      underground: string;
      diedOfAge: Outcome;
      starved: Outcome;
      caught: Outcome;
      /** What each state is called, indexed by AntState. */
      states: readonly string[];
      /** Two states are called differently depending on what the ant carries. */
      carryingFoodHome: string;
      returningEmpty: string;
      toChamber: string;
      why: AntReasons;
    };

    movement: {
      target: string;
      arrived: string;
      route(steps: number): string;
      sensors(scent: string, left: string, ahead: string, right: string, decision: string): string;
      scentFood: string;
      scentHome: string;
      noScent: string;
      turnsLeft: string;
      turnsRight: string;
      keepsCourse: string;
      blocked: string;
      food: string;
      nothing: string;
    };

    queen: {
      title: string;
      role: string;
      dead: string;
      hungry: string;
      fed: string;
      whyAlive: string;
      whyDead: string;
    };

    egg: { title: string; role: string; state: string; why: string };
    larva: {
      title: string;
      role: string;
      hungryServed: string;
      hungryWaiting: string;
      fed: string;
      why: string;
      starved: Outcome;
    };
    pupa: { title: string; role: string; state: string; why: string; hatched: Outcome };

    spider: {
      title: string;
      role: string;
      hunting: string;
      leaving: string;
      whyAlive: string;
      defeated: Outcome;
      gone: Outcome;
      eaten(eaten: number, appetite: number): string;
    };
  };

  charts: {
    title: string;
    closeHint: string;
    closeLabel: string;
    population: string;
    workers: string;
    young: string;
    food: string;
    stores: string;
    onMap: string;
  };

  guide: {
    title: string;
    closeHint: string;
    closeLabel: string;
    topics: Topic[];
  };
}
