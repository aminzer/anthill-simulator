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
/** Ants younger than this stay in the nest: they nurse, dig or rest, but do not forage. */
export const YOUNG_AGE = TICKS_PER_DAY / 3;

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
export const PILE_SPAWN_EVERY = 900;
export const PILE_SPAWN_BELOW = 2000;
export const PILE_MIN_DISTANCE = 34;
/** Food left lying on the surface spoils: every this many ticks each cell of it loses a unit. */
export const ROT_EVERY = 600;
