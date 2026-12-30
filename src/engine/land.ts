import { countParcels } from './state';
import type { GameState } from './types';

/** Academic parcels the current university needs. */
export function academicTarget(s: GameState): number {
  return Math.round(8 * Math.pow(s.popIndex, 0.45));
}

export function academicShortfall(s: GameState): number {
  return Math.max(0, academicTarget(s) - countParcels(s, 'academic'));
}
