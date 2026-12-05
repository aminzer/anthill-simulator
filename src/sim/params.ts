/** Tunable behaviour constants. Distances are in cells, times in ticks, angles in radians. */

import { TICKS_PER_DAY } from '../config';

export const INITIAL_ANTS = 100;
/** Food already in the founding chamber when the colony starts. */
export const INITIAL_STORES = 200;
/** The queen stops laying once the colony is this large. */
export const MAX_ANTS = 1200;

// Movement
export const ANT_SPEED = 0.22;
export const TURN_RATE = 0.2;
/** Width of the random heading change applied each tick while walking freely. */
export const WANDER = 0.4;

// Sensing
export const SENSE_DISTANCE = 3.5;
export const SENSE_ANGLE = 0.7;
/** Pheromone readings below this count as "nothing there". */
export const SIGNAL_FLOOR = 0.01;
/** Within this many steps of an entrance a homebound ant smells the nest and walks straight in. */
export const NEST_SMELL_RADIUS = 8;

// Foraging
/** A forager that has found nothing for this long heads home. */
export const GIVE_UP_AFTER = 2400;
/** A homebound ant that has followed trails for this long stops trusting them and relies on its sense of direction. */
export const LOST_AFTER = 1200;

// Trails: an ant's mark weakens the further it has walked from the nest or the food.
export const HOME_TRAIL_FADE = 0.0012;
export const FOOD_TRAIL_FADE = 0.002;
export const EVAPORATE_EVERY = 8;
export const HOME_TRAIL_HALF_LIFE = 3000;
export const FOOD_TRAIL_HALF_LIFE = 600;

// Nest building
/** Ticks to excavate one cell. */
export const DIG_TICKS = 40;
/** At most this share of the colony digs at once. */
export const MAX_DIGGER_SHARE = 0.15;
/** How often the colony considers planning more nest. */
export const PLAN_EVERY = 30;
/** New work is planned while fewer than this many cells are waiting to be dug. */
export const PLAN_AHEAD = 60;
/** Chance that a dumped load of soil widens the mound by one cell. */
export const MOUND_GROWTH = 0.5;
export const MOUND_MAX_RADIUS = 14;

/**
 * Open cells the colony wants underground: room for the ants plus room for
 * stored food. Digging continues until the nest is this big.
 */
export function wantedNestArea(ants: number, foodStored: number): number {
  return Math.round(100 + ants * 1.2 + Math.min(foodStored, 6000) * 0.15);
}

// Life and death
/** Ticks of activity one unit of food gives an ant. An ant burns one tick's worth per tick. */
export const ENERGY_PER_FOOD = 4000;
export const ANT_MAX_ENERGY = 10000;
/** Below this an ant looks for something to eat. */
export const HUNGRY_BELOW = 4500;
/** Below this a forager gives up its search and heads home to eat. */
export const STARVING_BELOW = 2200;
export const LIFESPAN_MIN = TICKS_PER_DAY * 5.5;
export const LIFESPAN_MAX = TICKS_PER_DAY * 8;
/**
 * Ants younger than this stay in the nest: they nurse, dig or rest, but do not forage.
 * Real workers do the same, moving on to the risky outdoor work only later in life.
 */
export const YOUNG_AGE = TICKS_PER_DAY * 1.5;

// Queen
export const QUEEN_MAX_ENERGY = 12000;
export const QUEEN_HUNGRY_BELOW = 7000;
/** The queen burns energy faster than a worker. */
export const QUEEN_DRAIN = 2;
/** How often the queen may lay an egg. */
export const LAY_EVERY = 90;
export const LAY_COST = 1500;
/** She does not lay unless she has this much energy left afterwards. */
export const LAY_RESERVE = 3500;
/** Stored food per worker below which she stops laying, and at which she lays as fast as she can. */
export const LAY_MIN_STORES_PER_ANT = 0.5;
export const LAY_FULL_STORES_PER_ANT = 3.5;

// Brood
export const EGG_TICKS = 600;
/** Ticks of growth a larva needs, which it only gains while fed. */
export const LARVA_TICKS = 1500;
/** Ticks of growth one meal pays for; a larva needs LARVA_TICKS / MEAL_TICKS meals. */
export const MEAL_TICKS = 500;
/** A larva left hungry this long dies. */
export const LARVA_STARVES_AFTER = 3000;
export const PUPA_TICKS = 900;

// Food on the surface
export const INITIAL_PILES = 6;
export const FOOD_PER_CELL = 16;
/** Every this many ticks a new pile appears if the map is running low. */
export const PILE_SPAWN_EVERY = 2400;
export const PILE_SPAWN_BELOW = 2000;
export const PILE_MIN_DISTANCE = 34;
/** Piles turn up no further than this many steps from the nest, where foragers can find them. */
export const PILE_MAX_DISTANCE = 120;
/** Food left lying on the surface spoils: every this many ticks each cell of it loses a unit. */
export const ROT_EVERY = 900;

// Day and night. Hours of the 24-hour clock.
export const DAWN_START = 4.5;
export const DAWN_END = 6.5;
export const DUSK_START = 19.5;
export const DUSK_END = 21.5;
/** Light level (0..1) below which it counts as night and foragers stay in. */
export const NIGHT_BELOW = 0.3;

// Rain
export const RAIN_MIN_TICKS = 400;
export const RAIN_MAX_TICKS = 1000;
/** Dry weather between two showers lasts this long. */
export const DRY_SPELL_MIN = TICKS_PER_DAY;
export const DRY_SPELL_MAX = TICKS_PER_DAY * 3;
/** Ticks a shower takes to build up to full strength, and to tail off. */
export const RAIN_RAMP_TICKS = 150;
/** At full strength rain halves every trail in this many ticks. */
export const RAIN_WASH_HALF_LIFE = 100;
/** Piles of food that turn up when a shower ends. */
export const PILES_AFTER_RAIN = 1;

// Spiders
/** How often a spider gets the chance to turn up, and how likely it is to. */
export const SPIDER_CHECK_EVERY = 600;
export const SPIDER_SPAWN_CHANCE = 0.15;
export const SPIDER_FIRST_AFTER = TICKS_PER_DAY / 2;
/** Spiders leave colonies smaller than this alone. */
export const SPIDER_MIN_COLONY = 80;
/** Walking steps from the nest at which a spider turns up. */
export const SPIDER_SPAWN_DISTANCE = 70;
export const SPIDER_SPEED = 0.12;
/** How far a spider sees an ant. */
export const SPIDER_SENSE = 16;
/** How close an ant must be for the spider to bite it. */
export const SPIDER_REACH = 1.6;
/** The longest walk, in steps, a spider will take round water or rock to get at an ant it can smell. */
export const SPIDER_DETOUR = 40;
/** Ticks between bites; every bite kills an ant. */
export const SPIDER_BITE_EVERY = 40;
/** A fighting ant takes one point off per tick. */
export const SPIDER_HEALTH = 600;
/** A spider that has eaten this many ants has had enough. */
export const SPIDER_APPETITE = 10;
/** It also gives up and leaves after this long. */
export const SPIDER_MAX_STAY = 2400;
/** Ticks a departing spider takes to walk off. */
export const SPIDER_LEAVE_TICKS = 360;
/** With no ant in sight a spider closes in to this many steps from the nest, then roams. */
export const SPIDER_PROWL_RADIUS = 14;
/** Foragers with free jaws this close to a hunting spider go for it. */
export const ALARM_RADIUS = 9;
/** How close an ant must be to the spider to hurt it. */
export const FIGHT_REACH = 1.3;

// --- The user's tools --------------------------------------------------------

/** Boulders cannot be put this close to a nest entrance, so the colony can never be walled in at its door. */
export const ROCK_FREE_RADIUS = 4;
