import { END_YEAR, START_YEAR } from './eras';
import { snapshot } from './scenarios';
import { SAVE_VERSION } from './state';
import type { GameState, Snapshot } from './types';

export const SAVE_KEY = 'university-parking-tycoon:save';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface SaveFile {
  version: number;
  savedAt: string;
  state: GameState;
}

export type LoadResult =
  | { ok: true; state: GameState; savedAt: string }
  | { ok: false; reason: 'none' | 'corrupt' | 'incompatible'; message: string };

export function serialize(state: GameState): string {
  const file: SaveFile = { version: SAVE_VERSION, savedAt: new Date().toISOString(), state };
  return JSON.stringify(file);
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Structural validation; rejects anything that could put the engine in an invalid state. */
export function validateState(x: unknown): x is GameState {
  if (!x || typeof x !== 'object') return false;
  const s = x as Record<string, unknown>;
  const numeric = ['seed', 'rngState', 'year', 'turn', 'price', 'cash', 'popIndex', 'transitQuality', 'demandModifier', 'inducedDemand', 'bonusCapacity', 'demand', 'lastNetRevenue'];
  if (!numeric.every((k) => isNum(s[k]))) return false;
  if (!['briefing', 'event', 'report', 'ended'].includes(s.phase as string)) return false;
  const ind = s.ind as Record<string, unknown> | undefined;
  if (!ind || !['faculty', 'students', 'neighborhood', 'sustainability', 'autoDependence', 'inertia'].every((k) => isNum(ind[k]) && (ind[k] as number) >= 0 && (ind[k] as number) <= 100)) return false;
  if (!Array.isArray(s.parcels) || s.parcels.length < 20 || s.parcels.length > 26) return false;
  if (new Set(s.parcels.map((p: any) => p?.id)).size !== s.parcels.length) return false;
  if (!s.parcels.every((p: any) => p && isNum(p.id) && isNum(p.condition) && ['academic', 'lot', 'garage', 'green', 'vacant', 'housing', 'hospital'].includes(p.type))) return false;
  for (const k of ['commitments', 'debts', 'usedEvents', 'history', 'stats', 'pendingActions', 'turnNotes', 'turnLog']) {
    if (!Array.isArray(s[k])) return false;
  }
  const inRange = (o: unknown, keys: string[], hi: number) =>
    !!o && typeof o === 'object' && keys.every((k) => isNum((o as any)[k]) && (o as any)[k] >= 0 && (o as any)[k] <= hi);
  if (!isNum(s.startYear) || !isNum(s.endYear) || s.endYear <= s.startYear || typeof s.scenario !== 'string') return false;
  if (!isNum(s.politicalCapital) || s.politicalCapital < 0 || s.politicalCapital > 100) return false;
  if (!inRange(s.rel, ['president', 'cfo', 'hospital', 'city'], 100)) return false;
  if (!inRange(s.permits, ['faculty', 'staff', 'students', 'visitors', 'hospital'], 5)) return false;
  if (!Array.isArray(s.pledges) || !Array.isArray(s.sites) || !s.rules || typeof s.rules !== 'object' || !s.bridge) return false;
  if (!s.counters || typeof s.counters !== 'object' || !s.flags || typeof s.flags !== 'object') return false;
  return true;
}

/**
 * Bring a v2 save (the original 2D game) up to date. The campus and politics carry over; the new
 * institutions start from neutral relations, and an open parcel each becomes housing and the hospital.
 */
export function migrateV2(old: any): unknown {
  if (!old || typeof old !== 'object' || !Array.isArray(old.parcels) || !old.ind) return old;
  const s = JSON.parse(JSON.stringify(old));
  s.version = SAVE_VERSION;
  s.scenario = 'postwar';
  s.startYear = START_YEAR;
  s.endYear = END_YEAR;
  s.rules = {};
  s.rel = { president: 55, cfo: s.cash < 0 ? 35 : 55, hospital: 52, city: 52 };
  s.politicalCapital = 50;
  s.pledges = [];
  s.sites = [];
  s.permits = { faculty: 1, staff: 1, students: 1, visitors: 1, hospital: 1 };
  s.bridge = { opening: s.cash, capital: 0, grants: 0, event: 0, operating: 0, closing: s.cash };
  for (const type of ['hospital', 'housing']) {
    const open = s.parcels.find((p: any) => p.type === 'vacant');
    if (open) Object.assign(open, { type, since: s.year });
  }
  const fin = (f: any) => (f ? { otherIncome: 0, parkingTax: 0, ...f } : f);
  s.lastFinancials = fin(s.lastFinancials);
  let now: Snapshot;
  try {
    now = snapshot(s as GameState);
  } catch {
    return old;
  }
  const { congestion, driveShare, spillover, debt, president, cfo, hospital, city, politicalCapital } = now;
  const extra = { congestion, driveShare, spillover, debt, president, cfo, hospital, city, politicalCapital };
  s.stats = (s.stats ?? []).map((x: any) => ({ ...extra, ...x }));
  if (s.lastReport) {
    s.lastReport = {
      ...s.lastReport,
      before: { ...extra, ...s.lastReport.before },
      after: { ...extra, ...s.lastReport.after },
      annual: fin(s.lastReport.annual),
      bridge: { ...s.bridge, opening: s.lastReport.before.cash, operating: s.lastReport.annual.net * s.lastReport.annual.years, event: s.cash - s.lastReport.before.cash - s.lastReport.annual.net * s.lastReport.annual.years },
      reactions: [],
    };
  }
  return s;
}

export function deserialize(raw: string | null): LoadResult {
  if (raw === null) return { ok: false, reason: 'none', message: 'No saved game found.' };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, reason: 'corrupt', message: 'The saved game could not be read (corrupted data).' };
  }
  const file = parsed as Partial<SaveFile>;
  if (!file || typeof file !== 'object' || !isNum(file.version)) {
    return { ok: false, reason: 'corrupt', message: 'The saved game is missing version information.' };
  }
  if (file.version === 2) file.state = migrateV2(file.state) as GameState;
  else if (file.version !== SAVE_VERSION) {
    return { ok: false, reason: 'incompatible', message: `The saved game is from an incompatible version (${file.version}).` };
  }
  if (!validateState(file.state)) {
    return { ok: false, reason: 'corrupt', message: 'The saved game failed validation.' };
  }
  return { ok: true, state: file.state, savedAt: typeof file.savedAt === 'string' ? file.savedAt : '' };
}

export function saveGame(storage: StorageLike, state: GameState): boolean {
  try {
    storage.setItem(SAVE_KEY, serialize(state));
    return true;
  } catch {
    return false;
  }
}

export function loadGame(storage: StorageLike): LoadResult {
  try {
    return deserialize(storage.getItem(SAVE_KEY));
  } catch {
    return { ok: false, reason: 'corrupt', message: 'Browser storage is unavailable.' };
  }
}

export function clearSave(storage: StorageLike): void {
  try {
    storage.removeItem(SAVE_KEY);
  } catch {
    /* ignore */
  }
}

export function browserStorage(): StorageLike | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}
