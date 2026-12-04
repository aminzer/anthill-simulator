/**
 * Turns uneven frame times into a whole number of fixed-size simulation steps.
 * Leftover time carries over to the next frame.
 */
export class FixedStepper {
  readonly stepMs: number;
  readonly maxSteps: number;
  private accumulated = 0;

  /** @param maxSteps most steps handed out per call; time beyond that is dropped so a slow frame cannot snowball. */
  constructor(stepMs: number, maxSteps = 240) {
    this.stepMs = stepMs;
    this.maxSteps = maxSteps;
  }

  /** Adds elapsed (already speed-scaled) time and returns how many steps to run now. */
  advance(elapsedMs: number): number {
    this.accumulated += Math.max(0, elapsedMs);
    const steps = Math.floor(this.accumulated / this.stepMs);
    if (steps > this.maxSteps) {
      this.accumulated = 0;
      return this.maxSteps;
    }
    this.accumulated -= steps * this.stepMs;
    return steps;
  }

  /** Progress towards the next step, 0..1. For interpolating movement between steps. */
  get alpha(): number {
    return this.accumulated / this.stepMs;
  }

  reset(): void {
    this.accumulated = 0;
  }
}
