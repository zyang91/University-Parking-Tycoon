import { describe, expect, it } from 'vitest';
import {
  annualFinancials, annuity, approvalFor, capacity, cloneState, computeDemand, congestion, createInitialState,
  demandByGroup, deserialize, EMERGENCY_MIN_RATE, EVENTS, forecast, formatAction, getPolicy, GOVERNANCE, GROUPS, makePledge, MAX_PLEDGES, modeSplit, nextTurn, outstanding,
  parcelById, playTurn, POLICIES, policyBlocker, quoteAction, resolveEvent, SCENARIOS, serialize, siteOptions, STAKEHOLDERS,
  stakeholderFactors, stakeholderTarget, standing, submitPolicies, totalTurns, type GameState,
} from '../src/engine';

/** Deterministic pseudo-player that tries every kind of action on every kind of site. */
function chaos(seed: number, scenario: GameState['scenario'], onTurn: (before: GameState, after: GameState) => void): GameState {
  let s = createInitialState(seed, scenario);
  let k = seed;
  const roll = (n: number) => { k = (k * 1103515245 + 12345) % 2147483648; return k % n; };
  while (s.phase !== 'ended') {
    const queue: string[] = [];
    for (let i = 0; i < 12 && queue.length < 3; i++) {
      const p = POLICIES[roll(POLICIES.length)];
      const sites = siteOptions(s, p);
      const arg = p.id === 'set_permits' ? `students=${roll(5) / 2},visitors=${1 + roll(3) / 2}` : sites.length ? String(sites[roll(sites.length)]) : undefined;
      const concession = roll(2) === 0;
      if (!policyBlocker(s, p, queue, arg, concession)) queue.push(formatAction({ id: p.id, arg, concession }));
    }
    if (roll(3) === 0) s = makePledge(s, STAKEHOLDERS[roll(7)]);
    const mid = submitPolicies(s, queue);
    const after = resolveEvent(mid, roll(3));
    onTurn(s, after);
    s = nextTurn(after);
  }
  return s;
}

describe('financial identities', () => {
  it('the cash bridge and operating statement always reconcile, in every scenario', () => {
    for (const sc of SCENARIOS) for (let seed = 1; seed <= 25; seed++) {
      chaos(seed, sc.id, (before, after) => {
        const { bridge: b, annual: f } = after.lastReport!;
        expect(b.opening).toBe(before.cash);
        expect(b.closing).toBe(after.cash);
        expect(b.opening - b.capital + b.grants + b.event + b.operating).toBeCloseTo(b.closing, 4);
        expect(b.operating).toBe(f.net * f.years);
        expect(f.permitRevenue + f.otherIncome - f.operatingCost - f.maintenanceCost - f.programCost - f.debtService - f.interest - f.parkingTax).toBe(f.net);
        for (const w of STAKEHOLDERS) { expect(standing(after, w)).toBeGreaterThanOrEqual(0); expect(standing(after, w)).toBeLessThanOrEqual(100); }
        expect(after.politicalCapital).toBeGreaterThanOrEqual(0);
        expect(after.politicalCapital).toBeLessThanOrEqual(100);
        expect(deserialize(serialize(after)).ok).toBe(true);
      });
    }
  });
  it('bond payments amortize exactly to zero over twenty years', () => {
    const pay = annuity(500_000, 0.05);
    let owed = 500_000;
    for (let y = 0; y < 20; y++) owed = owed * 1.05 - pay;
    expect(owed).toBeCloseTo(0, 4);
    expect(outstanding({ label: { en: '', zh: '' }, annualPayment: pay, turnsRemaining: 4, rate: 0.05 })).toBe(500_000);
  });
  it('the city parking tax is charged on permit revenue only', () => {
    const s = createInitialState(1);
    const base = annualFinancials(s, 500, 5);
    s.flags.parkingTax = true;
    const taxed = annualFinancials(s, 500, 5);
    expect(taxed.parkingTax).toBe(Math.round(base.permitRevenue * 0.12));
    expect(taxed.net).toBe(base.net - taxed.parkingTax);
  });
});

describe('emergency pricing', () => {
  const ALL_FREE = 'set_permits@faculty=0,staff=0,students=0,visitors=0,hospital=0';
  it('ends free parking in every permit category once the credit line is exhausted', () => {
    const s = createInitialState(1, 'hybrid2020');
    s.cash = -300_000; // Still inside the credit line, so the proposal itself can go ahead.
    const broke = forecast(s, [ALL_FREE]);
    expect(broke.lastFinancials!.permitRevenue).toBe(0);
    for (const g of GROUPS) expect(broke.permits[g], g).toBe(EMERGENCY_MIN_RATE);
    expect(forecast(nextTurn(broke), []).lastFinancials!.permitRevenue).toBeGreaterThan(0);
  });
  it('leaves category rates alone while credit remains, and never lowers a rate', () => {
    const solvent = forecast(createInitialState(1), [ALL_FREE]);
    for (const g of GROUPS) expect(solvent.permits[g], g).toBe(0);
    const s = createInitialState(1, 'hybrid2020');
    s.cash = -2_500_000;
    s.permits.visitors = 2;
    expect(forecast(s, []).permits.visitors).toBe(2);
  });
});

describe('travel behavior', () => {
  it('demand by permit category sums to total demand', () => {
    const s = createInitialState(1);
    const d = demandByGroup(s);
    expect(Math.round(GROUPS.reduce((a, g) => a + d[g], 0))).toBe(computeDemand(s));
  });
  it('raising one category reduces that category only, students most of all', () => {
    const s = createInitialState(1);
    const base = demandByGroup(s);
    const drop = (g: 'students' | 'hospital') => {
      const t = cloneState(s);
      t.permits[g] = 2;
      const d = demandByGroup(t);
      for (const o of GROUPS) if (o !== g) expect(d[o]).toBeCloseTo(base[o]);
      return 1 - d[g] / base[g];
    };
    expect(drop('students')).toBeGreaterThan(drop('hospital'));
    expect(drop('hospital')).toBeGreaterThan(0);
  });
  it('mode shares always sum to one', () => {
    for (const sc of SCENARIOS) chaos(3, sc.id, (_, s) => {
      const m = modeSplit(s);
      expect(m.drive + m.transit + m.walk + m.bike + m.remote).toBeCloseTo(1, 6);
      for (const v of Object.values(m)) expect(v).toBeGreaterThanOrEqual(0);
    });
  });
  it('housing reduces student driving and hospital floors add staff driving', () => {
    const s = createInitialState(1);
    const h = cloneState(s); h.parcels[0].type = 'housing';
    expect(demandByGroup(h).students).toBeLessThan(demandByGroup(s).students);
    const m = cloneState(s); m.parcels[0].type = 'hospital';
    expect(demandByGroup(m).hospital).toBeGreaterThan(demandByGroup(s).hospital);
  });
  it('congestion rises with cars and with shortage', () => {
    const s = createInitialState(1);
    const more = cloneState(s); more.demand *= 2;
    expect(congestion(more)).toBeGreaterThan(congestion(s));
  });
});

describe('siting and land', () => {
  it('builds on the chosen parcel and marks it as a construction site', () => {
    const s = submitPolicies(createInitialState(1), ['build_lot@19']);
    expect(parcelById(s, 19)!.type).toBe('lot');
    expect(parcelById(s, 0)!.type).toBe('vacant');
    expect(s.sites).toEqual([19]);
    expect(resolveEvent(s, 0).sites).toEqual([]);
  });
  it('rejects a site that cannot take the project, and double-booking', () => {
    const s = createInitialState(1);
    expect(policyBlocker(s, getPolicy('build_lot')!, [], '6')).not.toBeNull();
    expect(policyBlocker(s, getPolicy('build_housing')!, ['build_lot@19'], '19')).not.toBeNull();
    expect(submitPolicies(s, ['build_lot@6']).parcels).toEqual(s.parcels);
  });
  it('demolition frees land that can then be redeveloped', () => {
    let s = submitPolicies(createInitialState(1), ['clear_parking@5', 'build_housing@5']);
    expect(parcelById(s, 5)!.type).toBe('housing');
    s = submitPolicies(createInitialState(1), ['clear_parking@5']);
    expect(capacity(s)).toBe(250);
  });
  it('expansion adds parcels and is recorded once', () => {
    const s = createInitialState(1);
    const t = submitPolicies(s, ['acquire_land@21']);
    expect(t.parcels).toHaveLength(21);
    expect(siteOptions(t, getPolicy('acquire_land')!)).toEqual([20, 22, 23]);
  });
});

describe('governance', () => {
  it('every policy has an approval rule or is an ordinary program ending', () => {
    for (const p of POLICIES) expect(GOVERNANCE[p.id] !== undefined || p.id.startsWith('end_'), p.id).toBe(true);
  });
  it('the quote shown is exactly what is charged', () => {
    const s = createInitialState(1);
    for (const a of ['price_up_25', 'price_up_25+', 'acquire_land', 'build_housing@0']) {
      const q = quoteAction(s, a)!;
      const t = submitPolicies(s, [a]);
      expect(t.pendingActions).toEqual([a]);
      expect(s.cash - t.bridge.capital + t.bridge.grants).toBe(t.cash);
      expect(t.bridge.capital).toBe(q.cost);
      expect(s.politicalCapital - t.politicalCapital).toBe(q.approval.capital);
    }
  });
  it('low trust makes approval dearer, and a concession makes it cheaper', () => {
    const s = createInitialState(1);
    s.year = 1978;
    s.rel.city = 30; s.ind.neighborhood = 35;
    const hard = approvalFor(s, 'acquire_land');
    s.rel.city = 70; s.ind.neighborhood = 70;
    const easy = approvalFor(s, 'acquire_land');
    expect(hard.capital).toBeGreaterThan(easy.capital);
    s.rel.city = 45; s.ind.neighborhood = 45;
    expect(approvalFor(s, 'acquire_land', true).capital).toBeLessThan(approvalFor(s, 'acquire_land').capital);
  });
  it('an unaffordable vote cannot be put on the agenda', () => {
    const s = createInitialState(1);
    s.politicalCapital = 2;
    expect(policyBlocker(s, getPolicy('build_housing')!, [])?.en).toMatch(/political capital/);
    expect(submitPolicies(s, ['build_housing']).pendingActions).toEqual([]);
  });
  it('explains every stakeholder: factors add up to the target', () => {
    const s = playTurn(createInitialState(4), ['price_up_25'], 0);
    const f = stakeholderFactors(s);
    for (const w of STAKEHOLDERS) {
      expect(stakeholderTarget(f[w])).toBeCloseTo(Math.max(0, Math.min(100, f[w].base + f[w].factors.reduce((a, x) => a + x.value, 0))));
    }
  });
  it('pledges pay now and are judged two turns later', () => {
    let s = makePledge(createInitialState(1), 'president');
    expect(s.politicalCapital).toBe(67);
    expect(makePledge(s, 'president')).toBe(s);
    s = makePledge(s, 'cfo');
    expect(s.pledges).toHaveLength(MAX_PLEDGES);
    expect(makePledge(s, 'city')).toBe(s);
    s = playTurn(s, []);
    expect(s.pledges).toHaveLength(2);
    s = playTurn(s, []);
    expect(s.pledges).toHaveLength(0);
    expect(s.lastReport!.notes.filter((n) => /Pledge (kept|broken)/.test(n.en))).toHaveLength(2);
  });
  it('a forecast changes nothing and matches an uneventful turn', () => {
    const s = createInitialState(9);
    const copy = JSON.stringify(s);
    const f = forecast(s, ['build_lot@0']);
    expect(JSON.stringify(s)).toBe(copy);
    expect(f.year).toBe(1953);
    expect(f.lastReport!.bridge.event).toBe(0);
  });
});

describe('scenarios', () => {
  it('each starts in its own year, runs to its own end, and is playable', () => {
    for (const sc of SCENARIOS) {
      const s = createInitialState(5, sc.id);
      expect(s.year).toBe(sc.start);
      const end = chaos(5, sc.id, () => {});
      expect(end.year).toBe(sc.end);
      expect(end.history).toHaveLength(totalTurns(sc.start, sc.end));
    }
  });
  it('the capital freeze allows one construction project per turn', () => {
    const s = createInitialState(1, 'austerity1990');
    expect(policyBlocker(s, getPolicy('convert_green')!, ['convert_academic@14'], '20')?.en).toMatch(/freeze/);
    expect(policyBlocker(createInitialState(1), getPolicy('build_lot')!, ['build_lot@0'], '9')).toBeNull();
  });
  it('has enough events that late scenarios are not empty', () => {
    expect(EVENTS.filter((e) => e.eras.includes('modern')).length).toBeGreaterThanOrEqual(10);
  });
});

describe('save migration', () => {
  it('upgrades a v2 save and keeps playing', () => {
    const v3 = playTurn(createInitialState(12), ['build_lot'], 0);
    const old = JSON.parse(serialize(v3));
    old.version = 2;
    for (const k of ['scenario', 'startYear', 'endYear', 'rules', 'rel', 'politicalCapital', 'pledges', 'permits', 'sites', 'bridge']) delete old.state[k];
    for (const p of old.state.parcels) if (p.type === 'housing' || p.type === 'hospital') p.type = 'vacant';
    const r = deserialize(JSON.stringify(old));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.cash).toBe(v3.cash);
      expect(r.state.parcels.some((p) => p.type === 'hospital')).toBe(true);
      expect(playTurn(r.state, ['transit_subsidy'], 0).year).toBe(1958);
    }
  });
  it('rejects a mangled v2 save without throwing', () => {
    expect(deserialize(JSON.stringify({ version: 2, state: { parcels: [1], ind: {} } })).ok).toBe(false);
    expect(deserialize(JSON.stringify({ version: 2, state: null })).ok).toBe(false);
  });
});

describe('scenario openings', () => {
  it('match the situation each scenario describes', () => {
    const fullness = Object.fromEntries(SCENARIOS.map((x) => {
      const s = createInitialState(1, x.id);
      return [x.id, s.demand / capacity(s)];
    }));
    expect(fullness.postwar).toBeGreaterThan(1);
    for (const id of ['expansion1970', 'austerity1990', 'multimodal2010']) expect(fullness[id]).toBeGreaterThan(0.65);
    expect(fullness.hybrid2020).toBeLessThan(0.45);
  });
});
