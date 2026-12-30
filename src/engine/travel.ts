/**
 * Travel behavior: who drives, what they pay, how everyone else arrives, and what that does to
 * the streets.
 *
 * DEMAND MODEL
 *   carShare(a)    = 0.25 + 0.60 · a/100                (a = automobile dependence, 0–100)
 *   e (elasticity) = 0.55 − 0.30 · a/100  (+0.15 with differentiated pricing)
 *   price term     = exp(−e·e_g · (p_g − 100) / 100)    for each permit category g
 *   alt            = reduction from transit quality and TDM programs, bounded to [−0.2, 0.6]
 *   demand_g       = K · share_g · popIndex · carShare(a) · price term · (1 − alt·alt_g) · size_g · telework_g
 *   demand         = Σ demand_g + induced
 *   K is calibrated so 1948 demand = 620 spaces.
 *
 *   e_g and alt_g express that students are the most price-sensitive and have the best alternatives,
 *   while hospital shift workers have the fewest. size_g grows hospital demand with medical
 *   floor space and shrinks student commuting when the university houses more students.
 */
import { C, capacity, clamp, countParcels, getCommitment, hasCommitment } from './state';
import type { CommitmentId, GameState, GroupId } from './types';

export const GROUPS: GroupId[] = ['faculty', 'staff', 'students', 'visitors', 'hospital'];

interface GroupTraits {
  /** Share of 1948 parking demand. */
  share: number;
  priceSensitivity: number;
  altSensitivity: number;
  /** How far hybrid work reduces this group's trips, relative to the campus average. */
  telework: number;
}

export const GROUP_TRAITS: Record<GroupId, GroupTraits> = {
  faculty: { share: 0.24, priceSensitivity: 0.8, altSensitivity: 0.8, telework: 1.2 },
  staff: { share: 0.28, priceSensitivity: 1.0, altSensitivity: 1.0, telework: 1.4 },
  students: { share: 0.2, priceSensitivity: 1.5, altSensitivity: 1.4, telework: 0.9 },
  visitors: { share: 0.1, priceSensitivity: 1.2, altSensitivity: 0.8, telework: 0.8 },
  hospital: { share: 0.18, priceSensitivity: 0.7, altSensitivity: 0.8, telework: 0.2 },
};

export const carShare = (a: number) => 0.25 + 0.6 * (a / 100);
export const DEMAND_K = C.INITIAL_DEMAND / carShare(C.INITIAL_AUTO_DEP);

export function elasticity(s: GameState): number {
  return 0.55 - 0.3 * (s.ind.autoDependence / 100) + (hasCommitment(s, 'differentiatedPricing') ? 0.15 : 0);
}

/** What one member of a group actually pays per year. */
export function groupPrice(s: GameState, g: GroupId, base = s.price): number {
  if (g === 'faculty' && hasCommitment(s, 'facultyPrivileges')) return 0;
  return base * s.permits[g];
}

const priceTerm = (e: number, p: number) => Math.exp((-e * (p - 100)) / 100);

/** Demand-weighted price response of the whole campus. */
export function priceFactor(s: GameState, price = s.price): number {
  const e = elasticity(s);
  return GROUPS.reduce((sum, g) => {
    const t = GROUP_TRAITS[g];
    return sum + t.share * priceTerm(e * t.priceSensitivity, groupPrice(s, g, price));
  }, 0);
}

function legacy(s: GameState, id: CommitmentId): number {
  const c = getCommitment(s, id);
  if (!c) return 0;
  return Math.min(1.6, 1 + c.turnsActive * 0.08);
}

/** Fractional reduction in car commuting from alternatives. */
export function alternativesReduction(s: GameState): number {
  const tq = s.transitQuality / 100;
  let alt = 0.25 * (tq - 0.7); // regional transit baseline relative to 1948
  alt += 0.12 * (0.4 + tq) * legacy(s, 'transitSubsidy');
  alt += 0.06 * legacy(s, 'shuttle');
  const bikeEra = s.year >= 2010 ? 0.08 : s.year >= 1990 ? 0.05 : 0.03;
  alt += bikeEra * legacy(s, 'bikeInfra');
  alt += 0.03 * legacy(s, 'carpool');
  alt += 0.04 * legacy(s, 'pedestrianCore');
  if (hasCommitment(s, 'cashOut')) alt += (0.05 + 0.05 * Math.min(1, s.price / 200)) * legacy(s, 'cashOut');
  return clamp(alt, -0.2, 0.6);
}

/** Hybrid work: the regional trend plus the university's own telework agreement. */
export function teleworkFactor(s: GameState): number {
  return s.demandModifier * (hasCommitment(s, 'telework') ? (s.year >= 2015 ? 0.9 : 0.96) : 1);
}

export const housingNeed = (s: GameState) => Math.max(1, Math.round(Math.pow(s.popIndex, 0.9)));
export const medicalNeed = (s: GameState) => Math.max(1, Math.round(Math.pow(s.popIndex, 0.6)));

function groupSize(s: GameState, g: GroupId): number {
  if (g === 'hospital') return 0.65 + 0.35 * countParcels(s, 'hospital');
  if (g === 'students') return clamp(1.12 - 0.12 * countParcels(s, 'housing'), 0.4, 1.12);
  return 1;
}

/** Cars seeking a space, by permit category, before induced demand. */
export function demandByGroup(s: GameState): Record<GroupId, number> {
  const e = elasticity(s);
  const alt = alternativesReduction(s);
  const base = DEMAND_K * s.popIndex * carShare(s.ind.autoDependence);
  const away = 1 - teleworkFactor(s);
  const out = {} as Record<GroupId, number>;
  for (const g of GROUPS) {
    const t = GROUP_TRAITS[g];
    out[g] =
      base *
      t.share *
      groupSize(s, g) *
      priceTerm(e * t.priceSensitivity, groupPrice(s, g)) *
      Math.max(0.1, 1 - alt * t.altSensitivity) *
      Math.max(0.1, 1 - away * t.telework);
  }
  return out;
}

export function computeDemand(s: GameState): number {
  const d = demandByGroup(s);
  return Math.max(0, Math.round(GROUPS.reduce((sum, g) => sum + d[g], 0) + s.inducedDemand));
}

/** Average annual payment per occupied space across the current mix of parkers. */
export function averagePayment(s: GameState): number {
  const d = demandByGroup(s);
  const total = GROUPS.reduce((sum, g) => sum + d[g], 0);
  if (total <= 0) return 0;
  const paid = GROUPS.reduce((sum, g) => sum + d[g] * groupPrice(s, g), 0) / total;
  return paid * (hasCommitment(s, 'adminReserved') ? 0.97 : 1);
}

export interface ModeSplit {
  drive: number;
  transit: number;
  walk: number;
  bike: number;
  remote: number;
}

/** Commuters (peak person-trips) implied by the demand model. */
export const commuters = (s: GameState) => DEMAND_K * s.popIndex * (0.93 + 0.07 * countParcels(s, 'hospital'));

/**
 * How people reach campus. Driving comes straight from parking demand; everyone else is divided
 * among the alternatives in proportion to how good each one is. Shares always sum to 1.
 */
export function modeSplit(s: GameState): ModeSplit {
  const drive = clamp(s.demand / commuters(s), 0.02, 0.97);
  let rest = 1 - drive;
  const remote = Math.min(rest * 0.6, (1 - teleworkFactor(s)) * 0.8);
  rest -= remote;
  const w = {
    transit:
      0.55 * (s.transitQuality / 100) +
      (hasCommitment(s, 'transitSubsidy') ? 0.22 : 0) +
      (hasCommitment(s, 'shuttle') ? 0.12 : 0) +
      (hasCommitment(s, 'transitPartnership') ? 0.08 : 0),
    walk: 0.3 + 0.07 * countParcels(s, 'housing') + (hasCommitment(s, 'pedestrianCore') ? 0.12 : 0),
    bike: 0.03 + (hasCommitment(s, 'bikeInfra') ? (s.year >= 2010 ? 0.2 : s.year >= 1990 ? 0.12 : 0.07) : 0),
  };
  const total = w.transit + w.walk + w.bike;
  return { drive, remote, transit: (rest * w.transit) / total, walk: (rest * w.walk) / total, bike: (rest * w.bike) / total };
}

export const shortageCars = (s: GameState) => Math.max(0, s.demand - capacity(s));

/** How much of a shortage lands on neighborhood streets rather than being managed. */
export function spillMitigation(s: GameState): number {
  let m = 1;
  if (hasCommitment(s, 'enforcement')) m -= 0.25;
  if (hasCommitment(s, 'shuttle')) m -= 0.2;
  if (s.flags.residentialPermits) m -= 0.3;
  return Math.max(0.2, m);
}
/** Commuter cars parked on neighborhood streets. */
export const spilloverCars = (s: GameState) => Math.round(shortageCars(s) * spillMitigation(s));

/**
 * Street congestion, 0–100. Commuter cars, through traffic, and drivers circling for a space
 * share a road network that grows slowly; delay saturates as volume approaches capacity.
 */
export function congestion(s: GameState): number {
  const volume = s.demand + 0.6 * shortageCars(s) + 300;
  const roads = 2200 * (1 + Math.max(0, s.year - 1948) / 200) * (hasCommitment(s, 'pedestrianCore') ? 0.92 : 1);
  return clamp(Math.round(100 * (1 - Math.exp(-volume / roads))));
}
