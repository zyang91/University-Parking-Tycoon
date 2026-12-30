import { END_YEAR, START_YEAR } from './eras';
import { totalDebt } from './finance';
import { academicLand, C, capacity } from './state';
import { normalizeSeed } from './rng';
import { l } from './text';
import { commuters, computeDemand, congestion, spilloverCars } from './travel';
import { SAVE_VERSION } from './state';
import type { Commitment, Debt, GameState, Indicators, L, Parcel, ParcelType, Relations, Rules, ScenarioId, Snapshot } from './types';

export interface ScenarioDef {
  id: ScenarioId;
  start: number;
  end: number;
  name: L;
  summary: L;
  /** The institutional condition that shapes play. */
  constraint: L;
}

export const SCENARIOS: ScenarioDef[] = [
  {
    id: 'postwar',
    start: START_YEAR,
    end: END_YEAR,
    name: l('The Motor Age', '汽车时代'),
    summary: l(
      'Veterans are arriving by car. The campus is compact, the land is open, and nobody has yet asked what parking costs.',
      '退伍军人开着车来上学。校园紧凑，土地充裕，还没有人问过停车到底要花多少钱。',
    ),
    constraint: l('The full story: eight decades of consequences.', '完整历程：八十年的因果。'),
  },
  {
    id: 'expansion1970',
    start: 1970,
    end: END_YEAR,
    name: l('Growing Pains', '扩张之痛'),
    summary: l(
      'Enrollment has nearly doubled. The first garage is still being paid off and the neighbors have learned to organize.',
      '学生人数几乎翻了一番。第一座停车楼的贷款还没还完，而邻居们已经学会了组织起来。',
    ),
    constraint: l('City council is skeptical of anything that crosses Elm Street.', '市议会对任何越过榆树街的计划都心存疑虑。'),
  },
  {
    id: 'austerity1990',
    start: 1990,
    end: END_YEAR,
    name: l('Lean Years', '紧缩年代'),
    summary: l(
      'Reserves are thin, bonds are expensive, and an aging garage needs attention. Managing demand is cheaper than building supply.',
      '储备金微薄，债券利率高企，老旧的停车楼亟待维修。管理需求比增加供给更便宜。',
    ),
    constraint: l('Capital freeze: one construction project per turn.', '资本冻结：每回合只能开展一个建设项目。'),
  },
  {
    id: 'multimodal2010',
    start: 2010,
    end: 2040,
    name: l('The Climate Pledge', '气候承诺'),
    summary: l(
      'The university has promised carbon neutrality and inherited three garages. Land is scarce and the hospital wants to grow.',
      '学校承诺实现碳中和，却继承了三座停车楼。土地稀缺，医院还想扩建。',
    ),
    constraint: l('Everyone supports sustainability until it costs them a space.', '人人都支持可持续发展，直到它要占掉自己的车位。'),
  },
  {
    id: 'hybrid2020',
    start: 2020,
    end: 2050,
    name: l('Empty Tuesdays', '空荡的周二'),
    summary: l(
      'Hybrid work emptied the garages but not the debt. Decide what a commuter campus is for when fewer people commute.',
      '混合办公清空了停车楼，却没有清空债务。当通勤的人变少，通勤型校园还有什么意义？',
    ),
    constraint: l('Bond payments continue whether or not anyone parks.', '不管有没有人停车，债券都要照还。'),
  },
];

export const scenarioById = (id: ScenarioId) => SCENARIOS.find((x) => x.id === id) ?? SCENARIOS[0];

/** 1948 campus: 5 columns × 4 rows = 20 parcels × 5 land units = 100 units. */
const LAYOUT_1948: ParcelType[] = [
  'vacant', 'academic', 'academic', 'green', 'hospital',
  'lot', 'academic', 'green', 'academic', 'vacant',
  'vacant', 'academic', 'green', 'academic', 'lot',
  'housing', 'green', 'academic', 'academic', 'vacant',
];

const LANDMARKS: Record<number, { name: L; variant: string; since: number }> = {
  1: { name: l('Pell Library', '佩尔图书馆'), variant: 'library', since: 1911 },
  2: { name: l('Harrow Science Hall', '哈罗科学楼'), variant: 'science', since: 1926 },
  4: { name: l('Westbridge University Hospital', '西桥大学医院'), variant: 'hospital', since: 1932 },
  6: { name: l('Old Main', '老主楼'), variant: 'oldmain', since: 1884 },
  8: { name: l('Student Union', '学生活动中心'), variant: 'union', since: 1931 },
  11: { name: l('Aldous Chapel', '奥尔德斯礼拜堂'), variant: 'chapel', since: 1898 },
  13: { name: l('Marlowe Hall', '马洛楼'), variant: 'classical', since: 1907 },
  15: { name: l('Founders Residences', '创校者宿舍'), variant: 'quad', since: 1922 },
  17: { name: l('Ridley Fieldhouse', '里德利体育馆'), variant: 'fieldhouse', since: 1929 },
  18: { name: l('Sable Observatory', '塞布尔天文台'), variant: 'observatory', since: 1903 },
};

function baseParcels(): Parcel[] {
  return LAYOUT_1948.map((type, id) => {
    const mark = LANDMARKS[id];
    return { id, type, since: mark?.since ?? START_YEAR, condition: 100, ...(mark ? { name: mark.name, variant: mark.variant } : {}) };
  });
}

export function snapshot(s: GameState): Snapshot {
  const cap = capacity(s);
  const r = Math.round;
  return {
    year: s.year,
    capacity: cap,
    demand: r(s.demand),
    occupied: r(Math.min(cap, s.demand)),
    price: r(s.price),
    cash: r(s.cash),
    netRevenue: r(s.lastNetRevenue),
    faculty: r(s.ind.faculty),
    students: r(s.ind.students),
    neighborhood: r(s.ind.neighborhood),
    sustainability: r(s.ind.sustainability),
    autoDependence: r(s.ind.autoDependence),
    inertia: r(s.ind.inertia),
    academicLand: academicLand(s),
    congestion: congestion(s),
    driveShare: r((100 * s.demand) / commuters(s)),
    spillover: spilloverCars(s),
    debt: totalDebt(s),
    president: r(s.rel.president),
    cfo: r(s.rel.cfo),
    hospital: r(s.rel.hospital),
    city: r(s.rel.city),
    politicalCapital: r(s.politicalCapital),
  };
}

interface Setup {
  popIndex: number;
  price: number;
  cash: number;
  transitQuality: number;
  demandModifier?: number;
  /** Commuting habits already built up around ample parking. */
  inducedDemand?: number;
  ind: Indicators;
  rel: Relations;
  politicalCapital: number;
  rules: Rules;
  flags?: Record<string, boolean>;
  parcels: [id: number, type: ParcelType, since: number, condition?: number, name?: L][];
  commitments: Commitment[];
  debts: Debt[];
}

const commit = (id: Commitment['id'], since: number, turnsActive: number): Commitment => ({ id, since, turnsActive });
const PEMBERTON = l('Pemberton Memorial Garage', '彭伯顿纪念停车楼');
const ASHCROFT = l('The Ashcroft Deck', '阿什克罗夫特停车平台');
const ANNEX = l('Elm Street Garage', '榆树街停车楼');
const PROVOST = l('Provost Row Deck', '教务长街停车平台');
const bonds = (n: L) => l(`${n.en} bonds`, `${n.zh}债券`);

const SETUPS: Partial<Record<ScenarioId, Setup>> = {
  expansion1970: {
    popIndex: 1.8, price: 110, cash: 1_500_000, transitQuality: 52,
    ind: { faculty: 54, students: 42, neighborhood: 42, sustainability: 38, autoDependence: 66, inertia: 42 },
    rel: { president: 58, cfo: 54, hospital: 50, city: 42 },
    politicalCapital: 48, rules: { cityBias: -8 },
    parcels: [
      [0, 'lot', 1956], [5, 'garage', 1962, 80, PEMBERTON], [9, 'lot', 1959], [10, 'academic', 1964, 100, l('Whitcombe Laboratories', '惠特科姆实验室')],
    ],
    commitments: [commit('facultyPrivileges', 1955, 3)],
    debts: [{ label: bonds(PEMBERTON), annualPayment: 49_100, turnsRemaining: 3, rate: 0.05 }],
  },
  austerity1990: {
    popIndex: 2.35, price: 180, cash: 380_000, transitQuality: 48,
    ind: { faculty: 47, students: 45, neighborhood: 44, sustainability: 34, autoDependence: 68, inertia: 55 },
    rel: { president: 50, cfo: 38, hospital: 46, city: 46 },
    politicalCapital: 42, rules: { capitalPerTurn: 1 },
    parcels: [
      [0, 'academic', 1968, 100, l('Delacroix Hall', '德拉克鲁瓦楼')], [5, 'garage', 1962, 36, PEMBERTON], [9, 'garage', 1978, 72, ASHCROFT],
      [10, 'academic', 1964, 100, l('Whitcombe Laboratories', '惠特科姆实验室')], [19, 'academic', 1983, 100, l('Bramwell Hall', '布拉姆韦尔楼')], [20, 'lot', 1967],
    ],
    commitments: [commit('facultyPrivileges', 1955, 7), commit('enforcement', 1976, 3), commit('shuttle', 1979, 2)],
    debts: [{ label: bonds(ASHCROFT), annualPayment: 49_100, turnsRemaining: 2, rate: 0.05 }],
  },
  multimodal2010: {
    popIndex: 2.75, price: 130, inducedDemand: 320, cash: 1_600_000, transitQuality: 54,
    ind: { faculty: 46, students: 52, neighborhood: 46, sustainability: 42, autoDependence: 68, inertia: 50 },
    rel: { president: 58, cfo: 50, hospital: 42, city: 52 },
    politicalCapital: 50, rules: {}, flags: { climatePlan: true },
    parcels: [
      [0, 'academic', 1968, 100, l('Delacroix Hall', '德拉克鲁瓦楼')], [5, 'garage', 1994, 64, PEMBERTON], [9, 'garage', 1978, 48, ASHCROFT],
      [10, 'academic', 1964, 100, l('Whitcombe Laboratories', '惠特科姆实验室')], [19, 'academic', 1983, 100, l('Bramwell Hall', '布拉姆韦尔楼')],
      [20, 'garage', 2003, 84, ANNEX], [21, 'academic', 1999, 100, l('Halvorsen Life Sciences', '哈尔沃森生命科学楼')],
    ],
    commitments: [commit('enforcement', 1976, 7), commit('shuttle', 1979, 6), commit('transitSubsidy', 2004, 1), commit('differentiatedPricing', 1998, 2)],
    debts: [{ label: bonds(ANNEX), annualPayment: 71_200, turnsRemaining: 3, rate: 0.05 }],
  },
  hybrid2020: {
    popIndex: 2.95, price: 165, inducedDemand: 260, cash: 700_000, transitQuality: 50, demandModifier: 0.76,
    ind: { faculty: 50, students: 52, neighborhood: 50, sustainability: 48, autoDependence: 62, inertia: 52 },
    rel: { president: 52, cfo: 36, hospital: 50, city: 52 },
    politicalCapital: 48, rules: {}, flags: { climatePlan: true },
    parcels: [
      [0, 'academic', 1968, 100, l('Delacroix Hall', '德拉克鲁瓦楼')], [5, 'garage', 1994, 40, PEMBERTON], [9, 'garage', 2008, 76, ASHCROFT],
      [10, 'academic', 1964, 100, l('Whitcombe Laboratories', '惠特科姆实验室')], [14, 'garage', 2014, 88, PROVOST],
      [19, 'academic', 1983, 100, l('Bramwell Hall', '布拉姆韦尔楼')], [20, 'garage', 2003, 60, ANNEX],
      [21, 'academic', 1999, 100, l('Halvorsen Life Sciences', '哈尔沃森生命科学楼')], [24, 'housing', 2016, 100, l('Railyard Commons', '铁路场公寓')],
    ],
    commitments: [commit('enforcement', 1976, 9), commit('shuttle', 1979, 8), commit('transitSubsidy', 2004, 3), commit('bikeInfra', 2009, 2), commit('differentiatedPricing', 1998, 4)],
    debts: [
      { label: bonds(ANNEX), annualPayment: 71_200, turnsRemaining: 1, rate: 0.05 },
      { label: bonds(PROVOST), annualPayment: 71_200, turnsRemaining: 3, rate: 0.05 },
    ],
  },
};

export function createInitialState(seedInput: number | string, scenario: ScenarioId = 'postwar'): GameState {
  const seed = normalizeSeed(seedInput);
  const def = scenarioById(scenario);
  const setup = SETUPS[def.id];
  const parcels = baseParcels();
  for (const [id, type, since, condition = 100, name] of setup?.parcels ?? []) {
    const next: Parcel = { id, type, since, condition, ...(name ? { name } : {}) };
    const i = parcels.findIndex((p) => p.id === id);
    if (i >= 0) parcels[i] = next;
    else parcels.push(next);
  }
  const cash = setup?.cash ?? 2_000_000;
  const state: GameState = {
    version: SAVE_VERSION,
    seed,
    rngState: seed,
    year: def.start,
    turn: 0,
    phase: 'briefing',
    scenario: def.id,
    startYear: def.start,
    endYear: def.end,
    rules: { ...(setup?.rules ?? {}) },
    rel: { ...(setup?.rel ?? { president: 60, cfo: 58, hospital: 55, city: 58 }) },
    politicalCapital: setup?.politicalCapital ?? 55,
    pledges: [],
    permits: { faculty: 1, staff: 1, students: 1, visitors: 1, hospital: 1 },
    sites: [],
    bridge: { opening: cash, capital: 0, grants: 0, event: 0, operating: 0, closing: cash },
    parcels,
    price: setup?.price ?? C.BASE_PRICE,
    cash,
    popIndex: setup?.popIndex ?? 1,
    transitQuality: setup?.transitQuality ?? 70,
    demandModifier: setup?.demandModifier ?? 1,
    inducedDemand: setup?.inducedDemand ?? 0,
    bonusCapacity: 0,
    ind: { ...(setup?.ind ?? { faculty: 60, students: 55, neighborhood: 65, sustainability: 50, autoDependence: C.INITIAL_AUTO_DEP, inertia: 20 }) },
    commitments: (setup?.commitments ?? []).map((c) => ({ ...c })),
    debts: (setup?.debts ?? []).map((d) => ({ ...d })),
    counters: {
      lotsBuilt: 0,
      garagesBuilt: 0,
      conversionsToAcademic: 0,
      conversionsToGreen: 0,
      committees: 0,
      priceIncreases: 0,
      priceCuts: 0,
      tdmAdopted: 0,
      programsTerminated: 0,
      donorGarages: 0,
      academicBuildingsAdded: 0,
      academicShortfallTurns: 0,
    },
    flags: { ...(setup?.flags ?? {}) },
    usedEvents: [],
    demand: C.INITIAL_DEMAND,
    lastNetRevenue: 0,
    lastFinancials: null,
    pendingActions: [],
    pendingEventId: null,
    turnNotes: [],
    turnLog: [],
    history: [],
    stats: [],
    lastReport: null,
  };
  state.demand = computeDemand(state);
  state.stats.push(snapshot(state));
  return state;
}
