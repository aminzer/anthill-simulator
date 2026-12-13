import { GUIDE_EN } from './guide.en';
import { pluralEn } from './plural';
import type { Strings } from './strings';

/** British conventions: 12,345 for numbers, and "5 December at 20:02" on the same 24-hour clock the game keeps. */
const LOCALE = 'en-GB';

/** A whole number with English digit grouping: 12,345. */
function num(value: number): string {
  return value.toLocaleString(LOCALE);
}

/** The number followed by the matching word form: "1 egg", "3 eggs". */
function count(value: number, one: string, other: string): string {
  return `${num(value)} ${pluralEn(value, one, other)}`;
}

const ants = (value: number): string => count(value, 'ant', 'ants');
const eggs = (value: number): string => count(value, 'egg', 'eggs');
const cells = (value: number): string => count(value, 'cell', 'cells');

export const en: Strings = {
  locale: LOCALE,
  pageTitle: 'Anthill Simulator',

  html: {
    canvasLabel: 'Map of the anthill',
    toolbarLabel: 'Simulation controls',
    menu: 'Menu',
    menuHint: 'Menu: new simulation, save, load, settings (Esc)',
    brand: 'Anthill',
    speed: 'Speed',
    speedHint: 'Speed (keys 1–5; Shift + > is faster, Shift + < is slower)',
    layer: 'Layer',
    layerHint: 'Switch layer (Tab or L)',
    surface: 'Surface',
    underground: 'Underground',
    trails: 'Trails',
    foodTrail: 'To food',
    foodTrailHint: 'Show the scent that leads to food (T)',
    homeTrail: 'Home',
    homeTrailHint: 'Show the scent that leads home (H)',
    click: 'Click',
    clickLabel: 'What a click on the map does',
    inspect: 'Inspect',
    inspectHint: 'Click an ant to see what it is doing (I)',
    food: 'Food',
    foodHint: 'Click the ground to drop food (E)',
    rock: 'Rock',
    rockHint: 'Click the ground to put down a rock that ants will have to walk around (R)',
    clearRock: 'Remove rock',
    clearRockHint: 'Click a rock to take it away (X)',
    spider: 'Spider',
    spiderHint: 'Click the ground to let a spider loose there (P)',
    weather: 'Weather',
    rain: 'Rain',
    rainHint: 'Turn the rain on or off. The button is lit while it rains',
    fit: 'Whole map',
    fitHint: 'Show the whole map (F)',
    charts: 'Charts',
    chartsHint: 'How the population and the food stores have changed (C)',
    guide: 'Guide',
    guideHint: 'How it all works, and how it is in nature (G)',
    colony: 'Colony',
    queen: 'Queen',
    workers: 'Workers',
    eggs: 'Eggs',
    larvae: 'Larvae',
    pupae: 'Pupae',
    nest: 'Nest',
    born: 'Born',
    died: 'Died',
    spiders: 'Spiders',
    inspector: 'Inspector',
    back: 'Back',
    backHint: 'Back (Esc)',
    closeMenu: 'Close the menu',
    resume: 'Resume',
    newSimulation: 'New simulation',
    save: 'Save',
    load: 'Load',
    settings: 'Settings',
    language: 'Language',
    languageHint: 'Interface language',
    pausedNote: 'The simulation is paused while the menu is open.',
    newMap: 'New map',
    newMapDetail: 'A random map, from day one',
    sameMap: 'Same map',
    sameMapDetail: 'This map again, from day one',
    replaceNote: 'The current simulation will be replaced. Save it first if you want to keep the colony.',
    savesLabel: 'Saves in the browser',
    noSaves: 'There are no saves in this browser yet.',
    openFile: 'Open a save file…',
    openFileDetail: 'Carry on a simulation from a downloaded file',
    savesNote:
      'Saves are kept in this browser and are lost if its data is cleared. Any of them can be downloaded as a file — as a backup, or to open on another computer.',
    help: 'Drag to move the map · wheel to zoom · click an ant to inspect it · Tab switches layer · G for the guide · C for charts · Esc for the menu',
  },

  count: {
    ants,
    eggs,
    larvae: (value) => count(value, 'larva', 'larvae'),
    pupae: (value) => count(value, 'pupa', 'pupae'),
    cells,
    chambers: (value) => count(value, 'chamber', 'chambers'),
  },

  time: {
    dayClock: (day, clock) => `Day ${day} · ${clock}`,
    day: (day) => `Day ${day}`,
    moment: (day, clock) => `day ${day}, ${clock}`,
    span: (hours, minutes) =>
      hours === 0 ? `${minutes} min` : minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`,
  },

  controls: {
    pause: 'Pause',
    pauseHint: 'Pause (Space)',
    resume: 'Resume',
    resumeHint: 'Resume (Space)',
    speedKey: (key) => `key ${key}`,
    tick: (tick) => `tick ${tick}`,
    perf: (framesPerSecond, ticksPerSecond) => `${framesPerSecond} fps · ${ticksPerSecond} ticks/s`,
    night: 'Night',
    day: 'Day',
    dawn: 'Dawn',
    dusk: 'Dusk',
    rain: 'rain',
    clear: 'clear',
  },

  colony: {
    queenDead: 'Dead',
    queenStarving: 'Starving',
    queenHungry: 'Hungry',
    queenFed: 'Fed',
    none: 'None',
    eggsLaid: (value) => `eggs laid: ${num(value)}`,
    alertColonyDead: 'The colony has died out.',
    alertQueenDead: 'The queen is dead. There will be no new eggs, and the colony will slowly fade away.',
    alertSpider: 'A spider is hunting the ants.',
    workersDetail: (outside, digging, nursing) =>
      `outside: ${num(outside)} · digging: ${num(digging)} · feeding: ${num(nursing)}`,
    foodStored: (amount) => `${num(amount)} in store`,
    foodOnMap: (amount) => `${num(amount)} on the map`,
    statusFood: (amount) => `food in store: ${num(amount)}`,
    larvaeStarved: (value) => `larvae starved: ${num(value)}`,
    diedDetail: (ofAge, ofHunger, bySpiders) =>
      `old age: ${num(ofAge)} · hunger: ${num(ofHunger)} · spiders: ${num(bySpiders)}`,
    spiderLeaving: 'Leaving',
    spiderHunting: (percent) => `Hunting, strength ${percent}%`,
    spidersDefeated: (value) => `defeated: ${num(value)}`,
  },

  toasts: {
    surfaceOnly: 'This tool works only on the surface',
    rockBlocked: 'A rock cannot go here',
    noRock: 'There is no rock here',
    spidersSheltering: 'Spiders do not hunt at night or in the rain',
    spidersEnough: 'There are enough spiders already',
    spiderBlocked: 'A spider cannot walk here',
    saved: (moment) => `Saved: ${moment}`,
    saveNoRoom: 'Could not save: the browser is out of room. Delete the saves you do not need',
    saveMissing: 'This save was not found',
    saveDownloaded: 'Save file downloaded',
    saveDeleted: 'Save deleted',
    notSaveFile: 'Could not open: this is not a save file',
    opened: (moment) => `Simulation opened: ${moment}`,
    saveBroken: 'Could not open: this is not an anthill save, or it is damaged',
  },

  saves: {
    title: (day, clock, workers) => `Day ${day}, ${clock} · ${ants(workers)}`,
    savedAt: (when) => `Saved ${when}`,
    loadHint: 'Carry on from this save',
    downloadHint: 'Download this save as a file',
    deleteHint: 'Delete this save',
    deleteQuestion: 'Delete?',
    deleteConfirmHint: 'Press again to delete',
  },

  menu: {
    main: 'Menu',
    newSimulation: 'New simulation',
    load: 'Load',
    settings: 'Settings',
  },

  hover: {
    queen: 'Queen',
    queenDead: 'Queen, dead',
    soilDigging: 'Soil, being dug',
    soilPlanned: 'Soil, marked for digging',
    chamberFood: (amount) => `Chamber, food: ${num(amount)}`,
    spider: (percent) => `Spider, strength ${percent}%`,
    food: (units) => `Food, ${count(units, 'unit', 'units')}`,
  },

  cells: [
    'Grass',
    'Bare earth',
    'Sand',
    'Rock',
    'Water',
    'Soil',
    'Tunnel',
    'Chamber',
    'Nest entrance',
    'Anthill mound',
  ],

  inspector: {
    closeHint: 'Close (Esc)',
    closeLabel: 'Close the card',
    follow: 'Follow with the camera',
    more: (chapter) => `More: “${chapter}”`,
    percent: (value) => `${value}%`,
    remaining: (span) => `${span} left`,

    labels: {
      energy: 'Energy',
      age: 'Age',
      carrying: 'Carrying',
      where: 'Where',
      laid: 'Has laid',
      growth: 'Growth',
      development: 'Development',
      unfed: 'Unfed for',
      fedFor: 'Fed for',
      strength: 'Strength',
      eaten: 'Eaten',
    },

    ant: {
      title: (id) => `Worker no. ${num(id)}`,
      young: 'Young worker — works inside the nest',
      forager: 'Forager — gathers food outside',
      hungry: ' — hungry',
      age: (age, lifespan) =>
        `${age.toLocaleString(LOCALE, { maximumFractionDigits: 1 })} of ${lifespan.toLocaleString(LOCALE, { maximumFractionDigits: 1 })} days`,
      ageless: 'does not age',
      cargoFood: 'food',
      cargoSoil: 'a crumb of soil',
      cargoNone: 'nothing',
      onSurface: 'on the surface',
      underground: 'underground',
      diedOfAge: {
        state: 'Died of old age',
        why: 'Workers live from 5.5 to 8 game days. New ones, raised by the colony, take their place.',
      },
      starved: {
        state: 'Starved',
        why: 'Its energy ran out before it could eat. That happens when the stores are empty and food is far away.',
      },
      caught: {
        state: 'Caught by a spider',
        why: 'A spider grabs the nearest ant every few seconds. Only a crowd can fight it off.',
      },
      states: [
        'Resting',
        'Leaving the nest',
        'Looking for food',
        'Returning',
        'Carrying to the stores',
        'Unloading',
        'Going to dig',
        'Digging',
        'Carrying soil out',
        'Dumping soil',
        'Going to eat',
        'Fetching food to feed someone',
        'Feeding',
        'Fighting',
      ],
      carryingFoodHome: 'Carrying food home',
      returningEmpty: 'Returning empty-handed',
      toChamber: 'Going to a chamber',
      why: {
        resting:
          'Once rested, it picks a job in this order: eat, if hungry; feed the queen or a larva; dig. If none of that is needed, a young worker stays and waits, while a forager goes out for food — but not at night and not in the rain.',
        leaving: 'Walking to the exit to look for food on the surface.',
        searching:
          'Heads to where the “to food” trail smells stronger. With no trail, it wanders at random. Behind it, it leaves a “home” trail.',
        returningWithFood: 'On the way it marks the path with the “to food” trail — other ants will follow it to this food.',
        returningEmpty:
          'Heading home with nothing: it searched for a long time, grew hungry, night fell, it started to rain, or it has just carried soil out.',
        storing: 'Carrying food to one of the chambers where the colony keeps its stores.',
        toChamber: 'There is nothing to do for now, so it is going to a chamber to rest.',
        unloading: 'Puts its load down in the chamber and settles to rest.',
        toDig: 'The colony grew cramped and marked out new tunnels. The ant is going to the nearest place to dig.',
        digging: 'Digging out a cell of soil. Then it will carry the crumb outside.',
        hauling: 'Carrying the dug soil to the nest exit.',
        dumping: 'Carrying soil to the edge of the mound to drop it there. That is how the heap by the entrance grows.',
        eating: 'It is hungry and going to the stores. One unit of food restores 40% of its energy.',
        fetching: 'Going to the stores for food for the hungry queen or a larva.',
        feeding: 'Carrying food to whoever is hungry. The queen is fed first, then the larva that has waited longest.',
        fighting: 'Attacking the spider. Every ant next to the spider wears its strength down a little.',
      },
    },

    movement: {
      target: 'How it moves: straight to its goal.',
      arrived: 'How it moves: it is already there.',
      route: (steps) =>
        `How it moves: by the shortest way, step by step to wherever the goal is nearer. ${cells(steps)} to go.`,
      sensors: (scent, left, ahead, right, decision) =>
        `Sensors for the ${scent} scent: left ${left}, ahead ${ahead}, right ${right}. ${decision}`,
      scentFood: '“to food”',
      scentHome: '“home”',
      noScent: 'No scent — it wanders at random.',
      turnsLeft: 'Stronger on the left — it turns left.',
      turnsRight: 'Stronger on the right — it turns right.',
      keepsCourse: 'No weaker ahead — it keeps its course.',
      blocked: 'blocked',
      food: 'food',
      nothing: 'none',
    },

    queen: {
      title: 'Queen',
      role: 'The only one in the colony that lays eggs',
      dead: 'Dead',
      hungry: 'Hungry — waiting to be fed',
      fed: 'Fed',
      whyAlive:
        'She does not go for food herself — the workers feed her. She lays an egg when she is fed, there is room in the nursery chamber and the stores hold enough food for every worker. She does not rule the colony.',
      whyDead:
        'The queen starved to death. There will be no new eggs, and the colony will fade away once the last workers grow old.',
    },

    egg: {
      title: 'Egg',
      role: 'The first stage of development',
      state: 'Maturing',
      why: 'An egg does not need feeding. In 2 game hours a larva will hatch from it.',
    },
    larva: {
      title: 'Larva',
      role: 'The second stage: it grows as long as it is fed',
      hungryServed: 'Hungry — food is on its way',
      hungryWaiting: 'Hungry — waiting for food',
      fed: 'Fed and growing',
      why: 'It cannot feed itself — the workers feed it. One meal is enough for a third of its growth. A hungry larva does not grow, and if it is not fed for about 10 game hours, it dies.',
      starved: {
        state: 'Starved',
        why: 'It went unfed for too long. That happens when the stores are empty or there are too few workers in the nest.',
      },
    },
    pupa: {
      title: 'Pupa',
      role: 'The third stage: it is turning into an adult ant',
      state: 'Transforming',
      why: 'A pupa neither eats nor moves. In 3 game hours a new worker will emerge from it.',
      hatched: {
        state: 'A worker has emerged from the pupa',
        why: 'The new worker will spend its first day and a half in the nest, and then start going out for food.',
      },
    },

    spider: {
      title: 'Spider',
      role: 'A predator: it hunts ants on the surface',
      hunting: 'Hunting',
      leaving: 'Leaving',
      whyAlive:
        'It walks to the nearest ant and grabs it once the ant is close. It will leave when it has eaten its fill, tires of waiting, or when night falls or it starts to rain.',
      defeated: {
        state: 'Defeated by the ants',
        why: 'The ants overcame it by numbers. What was left of it became food for the colony.',
      },
      gone: {
        state: 'Gone',
        why: 'The spider left by itself: it ate its fill, tired of waiting, or was driven off by night or rain.',
      },
      eaten: (eaten, appetite) => `${num(eaten)} of ${num(appetite)}`,
    },
  },

  charts: {
    title: 'Charts',
    closeHint: 'Close (C)',
    closeLabel: 'Close the charts',
    population: 'Population',
    workers: 'Workers',
    young: 'Eggs, larvae and pupae',
    food: 'Food',
    stores: 'In the stores',
    onMap: 'On the surface',
  },

  guide: {
    title: 'Guide',
    closeHint: 'Close (Esc)',
    closeLabel: 'Close the guide',
    topics: GUIDE_EN,
  },
};
