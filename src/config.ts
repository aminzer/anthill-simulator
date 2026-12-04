/** World size in cells. Both layers share it. */
export const WORLD_WIDTH = 320;
export const WORLD_HEIGHT = 200;

/** Simulation ticks per real second at 1x speed. */
export const TICKS_PER_SECOND = 30;

/** One simulated day lasts four real minutes at 1x speed. */
export const TICKS_PER_DAY = TICKS_PER_SECOND * 60 * 4;

/** Speed multipliers offered in the UI. */
export const SPEEDS = [1, 2, 4, 8, 16] as const;
