import { MatchPhase } from './match-types.js';

export class InvalidPhaseTransitionError extends Error {
  constructor(public readonly currentPhase: MatchPhase, public readonly attemptedPhase: MatchPhase) {
    super(`Illegal match phase transition from ${currentPhase} to ${attemptedPhase}`);
    this.name = 'InvalidPhaseTransitionError';
  }
}

export class MatchPhaseEngine {
  private current: MatchPhase;

  constructor(initialPhase: MatchPhase = 'PRE_MATCH') {
    this.current = initialPhase;
  }

  public get currentPhase(): MatchPhase {
    return this.current;
  }

  public canTransitionTo(target: MatchPhase): boolean {
    if (this.current === target) return true;
    if (target === 'ABANDONED' && this.current !== 'COMPLETED') return true;

    switch (this.current) {
      case 'PRE_MATCH':
        return target === 'FIRST_HALF';
      case 'FIRST_HALF':
        return target === 'HALF_TIME';
      case 'HALF_TIME':
        return target === 'SECOND_HALF';
      case 'SECOND_HALF':
        return target === 'COMPLETED' || target === 'FULL_TIME_PENDING_EXTRA_TIME';
      case 'FULL_TIME_PENDING_EXTRA_TIME':
        return target === 'EXTRA_TIME_FIRST_HALF';
      case 'EXTRA_TIME_FIRST_HALF':
        return target === 'EXTRA_TIME_HALF_TIME';
      case 'EXTRA_TIME_HALF_TIME':
        return target === 'EXTRA_TIME_SECOND_HALF';
      case 'EXTRA_TIME_SECOND_HALF':
        return target === 'COMPLETED' || target === 'PENALTY_SHOOTOUT';
      case 'PENALTY_SHOOTOUT':
        return target === 'COMPLETED';
      case 'COMPLETED':
      case 'ABANDONED':
        return false;
      default:
        return false;
    }
  }

  public transitionTo(target: MatchPhase): void {
    if (!this.canTransitionTo(target)) {
      throw new InvalidPhaseTransitionError(this.current, target);
    }
    this.current = target;
  }
}
