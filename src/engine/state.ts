import { eraFor } from './eras';
import type {
  Commitment,
  CommitmentId,
  Effects,
  GameState,
  L,
  Parcel,
  ParcelType,
  StakeholderId,
} from './types';

// v2: all generated text is stored bilingually ({ en, zh }).
// v3: siting, permit categories, governance and scenarios. v2 saves are migrated on load.
export const SAVE_VERSION = 3;

/** Gameplay constants (illustrative, in constant game dollars). */
export const C = {
  LOT_SPACES: 250,
  GARAGE_SPACES: 800,
  SHARED_SPACES: 300,
  ADMIN_RESERVED_SPACES: 40,
  LAND_UNITS_PER_PARCEL: 5,
  INITIAL_DEMAND: 620,
  INITIAL_AUTO_DEP: 45,
  BASE_PRICE: 100,
  OPEX_PER_SPACE: 18,
  LOT_MAINTENANCE: 6000,
  GARAGE_MAINTENANCE: 28000,
  GARAGE_DECAY_PER_TURN: 12,
  CREDIT_LINE: 1_000_000,
  INTEREST_RATE: 0.04,
};

export function clamp(v: number, lo = 0, hi = 100): number {
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, v));
}

export function countParcels(s: GameState, type: ParcelType): number {
  return s.parcels.filter((p) => p.type === type).length;
}

export function hasCommitment(s: GameState, id: CommitmentId): boolean {
  return s.commitments.some((c) => c.id === id);
}

export function getCommitment(s: GameState, id: CommitmentId): Commitment | undefined {
  return s.commitments.find((c) => c.id === id);
}

export function addCommitment(s: GameState, id: CommitmentId): void {
  if (!hasCommitment(s, id)) s.commitments.push({ id, since: s.year, turnsActive: 0 });
}

export function removeCommitment(s: GameState, id: CommitmentId): void {
  s.commitments = s.commitments.filter((c) => c.id !== id);
}

/** Effective capacity in spaces, after degraded garages and reserved spaces. */
export function capacity(s: GameState): number {
  let cap = 0;
  for (const p of s.parcels) {
    if (p.type === 'lot') cap += C.LOT_SPACES;
    if (p.type === 'garage') cap += C.GARAGE_SPACES * (p.condition < 40 ? 0.8 : 1);
  }
  if (s.flags.wideStalls) cap *= 0.92;
  if (s.flags.compactStalls) cap *= 1.05;
  if (s.flags.annexLot) cap += 400;
  if (s.flags.hospitalLease) cap -= 300;
  if (hasCommitment(s, 'sharedParking')) cap += C.SHARED_SPACES;
  if (hasCommitment(s, 'adminReserved')) cap -= C.ADMIN_RESERVED_SPACES;
  cap += s.bonusCapacity;
  return Math.max(0, Math.round(cap));
}

export function academicLand(s: GameState): number {
  return countParcels(s, 'vacant') * C.LAND_UNITS_PER_PARCEL;
}

export function landCost(s: GameState): number {
  return eraFor(s.year).landCost;
}

/** Apply a declarative effect bundle with bounds checking. Mutates `s`. */
export function applyEffects(s: GameState, e: Effects): void {
  if (e.cash) s.cash += e.cash;
  const keys = ['faculty', 'students', 'neighborhood', 'sustainability', 'autoDependence', 'inertia'] as const;
  for (const k of keys) {
    const d = e[k];
    if (d) s.ind[k] = clamp(s.ind[k] + d);
  }
  for (const k of ['president', 'cfo', 'hospital', 'city'] as const) {
    const d = e[k];
    if (d) s.rel[k] = clamp(s.rel[k] + d);
  }
  if (e.politicalCapital) s.politicalCapital = clamp(s.politicalCapital + e.politicalCapital);
  if (e.transitQuality) s.transitQuality = clamp(s.transitQuality + e.transitQuality);
  if (e.popIndexMult) s.popIndex = Math.max(0.2, s.popIndex * e.popIndexMult);
  if (e.demandModifierMult) s.demandModifier = clamp(s.demandModifier * e.demandModifierMult, 0.3, 1.5);
  if (e.bonusCapacity) s.bonusCapacity = Math.max(0, s.bonusCapacity + e.bonusCapacity);
  if (e.priceMult) s.price = clamp(Math.round(s.price * e.priceMult), 0, 5000);
  if (e.flags) Object.assign(s.flags, e.flags);
  if (e.note) s.turnNotes.push(e.note);
}

/** Pick the first parcel of the given types (in preference order). */
export function findParcel(s: GameState, types: ParcelType[]): Parcel | undefined {
  for (const t of types) {
    const p = s.parcels.find((x) => x.type === t);
    if (p) return p;
  }
  return undefined;
}

export function setParcel(p: Parcel, type: ParcelType, year: number, name?: L, variant?: string): void {
  p.type = type;
  p.since = year;
  p.condition = 100;
  p.name = name;
  p.variant = variant;
}

/** Deep clone; game state is plain JSON data. */
export function cloneState(s: GameState): GameState {
  return JSON.parse(JSON.stringify(s)) as GameState;
}

/** Inertia multiplier applied to the political and financial cost of reversing car-oriented policy. */
export function inertiaMultiplier(s: GameState): number {
  return 1 + s.ind.inertia / 100;
}

/** Read or adjust any stakeholder, whichever part of the state holds it. */
export function standing(s: GameState, who: StakeholderId): number {
  return who === 'faculty' || who === 'students' || who === 'neighborhood' ? s.ind[who] : s.rel[who];
}
export function adjustStanding(s: GameState, who: StakeholderId, delta: number): void {
  if (who === 'faculty' || who === 'students' || who === 'neighborhood') s.ind[who] = clamp(s.ind[who] + delta);
  else s.rel[who] = clamp(s.rel[who] + delta);
}

/** Land beyond the original 20 parcels: rowhouse blocks across Elm Street and a disused rail yard. */
export const NEIGHBORHOOD_PARCELS = [20, 21, 22, 23];
export const RAILYARD_PARCELS = [24, 25];
export const EXPANSION_PARCELS = [...NEIGHBORHOOD_PARCELS, ...RAILYARD_PARCELS];

export function parcelById(s: GameState, id: number): Parcel | undefined {
  return s.parcels.find((p) => p.id === id);
}
export const neighborhoodTaken = (s: GameState) => s.parcels.filter((p) => NEIGHBORHOOD_PARCELS.includes(p.id)).length;
