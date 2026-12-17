/**
 * Deterministic 32-bit PRNG (Mulberry32).
 * Ensures identical simulation replay on any platform (Node, Browser, React Native).
 */
export class DeterministicPRNG {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  /**
   * Returns the current internal 32-bit PRNG state for deterministic serialization.
   */
  public getState(): number {
    return this.state >>> 0;
  }

  /**
   * Restores a DeterministicPRNG instance from a previously captured internal state.
   */
  public static fromState(state: number): DeterministicPRNG {
    const prng = new DeterministicPRNG(0);
    prng.state = state >>> 0;
    return prng;
  }

  /**
   * Returns a pseudo-random float in [0, 1)
   */
  public next(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /**
   * Returns an integer in range [min, max] inclusive
   */
  public nextInt(min: number, max: number): number {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }

  /**
   * Evaluates if an event with probability p (0 to 1) occurs
   */
  public chance(probability: number): boolean {
    return this.next() < probability;
  }

  /**
   * Returns an integer in range [min, max] inclusive (alias to nextInt)
   */
  public between(min: number, max: number): number {
    return this.nextInt(min, max);
  }

  /**
   * Deterministically shuffles an array in-place using Fisher-Yates.
   */
  public shuffle<T>(array: T[]): T[] {
    const copy = [...array];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = this.nextInt(0, i);
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
}
