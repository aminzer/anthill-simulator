/** Tunable behaviour constants. Distances are in cells, times in ticks, angles in radians. */

export const INITIAL_ANTS = 240;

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

// Food on the surface
export const INITIAL_PILES = 6;
export const FOOD_PER_CELL = 16;
/** Every this many ticks a new pile appears if the map is running low. */
export const PILE_SPAWN_EVERY = 900;
export const PILE_SPAWN_BELOW = 2200;
export const PILE_MIN_DISTANCE = 34;
