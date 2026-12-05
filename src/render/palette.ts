import { Cell, Layer } from '../sim/world';

export interface Swatch {
  color: readonly [number, number, number];
  /** How far a cell's colour may drift from the base, per channel. */
  variance: number;
}

const UNUSED: Swatch = { color: [255, 0, 255], variance: 0 };

function table(entries: Partial<Record<Cell, Swatch>>): Swatch[] {
  const out: Swatch[] = [];
  for (const cell of Object.values(Cell)) out[cell] = entries[cell] ?? UNUSED;
  return out;
}

/** Colours per layer, indexed by cell type. */
export const PALETTE: Record<Layer, Swatch[]> = {
  [Layer.Surface]: table({
    [Cell.Grass]: { color: [88, 128, 72], variance: 9 },
    [Cell.Dirt]: { color: [140, 110, 78], variance: 8 },
    [Cell.Sand]: { color: [198, 180, 132], variance: 7 },
    [Cell.Rock]: { color: [118, 118, 122], variance: 12 },
    [Cell.Water]: { color: [54, 106, 150], variance: 5 },
    [Cell.Entrance]: { color: [30, 22, 16], variance: 0 },
    [Cell.Mound]: { color: [166, 136, 96], variance: 10 },
  }),
  [Layer.Underground]: table({
    [Cell.Soil]: { color: [70, 51, 38], variance: 6 },
    [Cell.Rock]: { color: [62, 62, 68], variance: 9 },
    [Cell.Tunnel]: { color: [168, 138, 100], variance: 6 },
    [Cell.Chamber]: { color: [190, 160, 118], variance: 5 },
    [Cell.Entrance]: { color: [238, 226, 184], variance: 0 },
  }),
};

export const BACKGROUND = '#12100e';

export const ANT_COLOR = '#1b120b';
export const QUEEN_COLOR = '#5a2413';
/** Ring that marks the queen when the view is zoomed out. */
export const QUEEN_RING = 'rgba(255, 214, 120, 0.85)';
/** A dead queen. */
export const DEAD_COLOR = '#8a8178';
/** Eggs, larvae and pupae, indexed by BroodStage. */
export const BROOD_COLOR = ['#fbf7ec', '#f1dfa4', '#d9bf93'] as const;
export const BROOD_OUTLINE = 'rgba(70, 44, 22, 0.75)';
export const FOOD_COLOR = [228, 68, 52] as const;
/** A pellet of excavated soil being carried out. */
export const SOIL_COLOR = [214, 170, 110] as const;
/** Tint over soil the colony plans to dig. */
export const PLAN_COLOR = [255, 232, 170] as const;
/** Scent laid by ants carrying food: leads to food. */
export const FOOD_TRAIL_COLOR = [255, 222, 74] as const;
/** Scent laid by ants leaving the nest: leads home. */
export const HOME_TRAIL_COLOR = [196, 156, 255] as const;

export const SPIDER_COLOR = '#261a26';
/** The mark on a spider's back. */
export const SPIDER_MARK = '#c2452f';
/** Ring that marks a spider when the view is zoomed out. */
export const SPIDER_RING = 'rgba(255, 104, 78, 0.9)';
/** Laid over the surface at night; the first three numbers are the colour, the last how strong it gets. */
export const NIGHT_TINT = [8, 14, 44, 0.62] as const;
/** Laid over the surface in rain. */
export const RAIN_TINT = [52, 62, 80, 0.26] as const;
export const RAIN_COLOR = [196, 214, 238] as const;
/** The ring round the selected creature, and the lines that show how it finds its way. */
export const SELECTION_COLOR = 'rgba(255, 255, 255, 0.95)';
