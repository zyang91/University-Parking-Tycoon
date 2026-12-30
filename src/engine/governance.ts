/**
 * Institutional governance. The player proposes; institutions dispose.
 *
 *  - Every stakeholder's satisfaction moves toward a target built from named factors, so the game can
 *    always explain *why* someone is unhappy.
 *  - Each policy belongs to a decision-making body. The body's vote depends on what the proposal does
 *    to its members and on how much they trust you.
 *  - Political capital buys approval when the vote is short. A concession can be attached instead.
 */
import { outstanding } from './finance';
import { TDM_COMMITMENTS } from './policies';
import { capacity, clamp, countParcels, hasCommitment, neighborhoodTaken, standing } from './state';
import { l } from './text';
import { academicShortfall } from './land';
import { congestion, groupPrice, housingNeed, medicalNeed, shortageCars, spillMitigation } from './travel';
import type { FinancialBreakdown, GameState, L, StakeholderId } from './types';

export const STAKEHOLDERS: StakeholderId[] = ['president', 'cfo', 'faculty', 'students', 'hospital', 'city', 'neighborhood'];

export const STAKEHOLDER_INFO: Record<StakeholderId, { name: L; interest: L }> = {
  president: {
    name: l('University President', '大学校长'),
    interest: l('Wants a growing academic mission and a quiet campus.', '希望学术事业不断发展，校园风平浪静。'),
  },
  cfo: {
    name: l('Chief Financial Officer', '首席财务官'),
    interest: l('Wants an operating surplus, healthy reserves and modest debt.', '希望运营有盈余、储备充足、债务适度。'),
  },
  faculty: {
    name: l('Faculty & Staff', '教职工'),
    interest: l('Want a space near the door at a price they stopped noticing in 1955.', '想要离门口很近的车位，价格最好还是1955年那个水平。'),
  },
  students: {
    name: l('Students', '学生'),
    interest: l('Want affordable ways to get here, places to live, and somewhere to sit outside.', '想要负担得起的通勤方式、住处，以及能坐一坐的户外空间。'),
  },
  hospital: {
    name: l('Hospital Administration', '医院管理层'),
    interest: l('Needs access for shift workers and patients, clear streets, and room to grow.', '需要保障轮班员工和病人的通行、畅通的街道和扩建空间。'),
  },
  city: {
    name: l('City Government', '市政府'),
    interest: l('Wants moving traffic, working transit, and fewer angry phone calls.', '希望交通顺畅、公交好用、投诉电话少一些。'),
  },
  neighborhood: {
    name: l('Neighborhood Residents', '社区居民'),
    interest: l('Want to park on their own street and keep their houses.', '想在自家街上停车，并且保住自己的房子。'),
  },
};

export interface Factor {
  label: L;
  value: number;
}

/** Everything that currently pushes each stakeholder up or down. Targets are base + Σ factors. */
export function stakeholderFactors(s: GameState, fin: FinancialBreakdown | null = s.lastFinancials): Record<StakeholderId, { base: number; factors: Factor[] }> {
  const cap = capacity(s);
  const has = (id: Parameters<typeof hasCommitment>[1]) => hasCommitment(s, id);
  const shortage = s.demand > 0 ? shortageCars(s) / s.demand : 0;
  const vacancy = cap > 0 ? Math.max(0, cap - s.demand) / cap : 0;
  const spill = shortage * spillMitigation(s);
  const cong = congestion(s);
  const a = s.ind.autoDependence;
  const green = countParcels(s, 'green');
  const lots = countParcels(s, 'lot');
  const garages = countParcels(s, 'garage');
  const shortfall = academicShortfall(s);
  const beds = Math.max(0, housingNeed(s) - countParcels(s, 'housing'));
  const clinics = Math.max(0, medicalNeed(s) - countParcels(s, 'hospital'));
  const taken = neighborhoodTaken(s);
  const gap = (p: number) => (p - 100) / 100;
  const facGap = gap((groupPrice(s, 'faculty') + groupPrice(s, 'staff')) / 2);
  const stuGap = gap(groupPrice(s, 'students'));
  const hosGap = gap(groupPrice(s, 'hospital'));

  const revenue = (fin?.permitRevenue ?? 0) + (fin?.otherIncome ?? 0);
  const net = fin?.net ?? 0;
  const service = s.debts.reduce((sum, d) => sum + d.annualPayment, 0);
  const failing = s.parcels.filter((p) => p.type === 'garage' && p.condition < 40).length;
  const mood = (s.ind.faculty + s.ind.students + s.ind.neighborhood) / 3;

  const L_SHORT = l('Not enough spaces', '车位不足');
  const L_CONG = l('Traffic congestion', '交通拥堵');
  const f = (label: L, value: number): Factor => ({ label, value });
  const on = (c: boolean, v: number) => (c ? v : 0);

  return {
    faculty: {
      base: 63,
      factors: [
        f(L_SHORT, -shortage * 45),
        f(l('Permit price', '停车证价格'), facGap > 0 ? -Math.min(28, facGap * 12 * (0.5 + a / 100)) : -facGap * 8),
        f(l('Free faculty parking', '教职工免费停车'), on(has('facultyPrivileges'), 6)),
        f(l('Academic space shortfall', '教学用地短缺'), -shortfall * 5),
        f(l('Cash-out benefit', '停车现金补偿'), on(has('cashOut'), 3)),
        f(l('Flexible work', '弹性办公'), on(has('telework'), 3)),
        f(l('Transit subsidy', '公交补贴'), on(has('transitSubsidy'), 2)),
        f(l('Cars banned from the avenue', '大道禁行机动车'), on(has('pedestrianCore'), -2)),
        f(l('Half-empty facilities', '设施空置'), -vacancy * 5),
      ],
    },
    students: {
      base: 55,
      factors: [
        f(L_SHORT, -shortage * 15),
        f(l('Student permit price', '学生停车证价格'), -Math.max(-1, stuGap) * 5),
        f(l('Transit subsidy', '公交补贴'), on(has('transitSubsidy'), 8)),
        f(l('Bicycle network', '自行车网络'), on(has('bikeInfra'), 5)),
        f(l('Campus shuttle', '校园班车'), on(has('shuttle'), 5)),
        f(l('Car-free avenue', '无车大道'), on(has('pedestrianCore'), 5)),
        f(l('Public green space', '公共绿地'), green * 1.2),
        f(l('Student housing shortage', '学生住房短缺'), -beds * 5),
        f(l('Fairer permit tiers', '更公平的停车证分级'), on(has('differentiatedPricing'), 3) + on(has('cashOut'), 2)),
        f(l('Privileges for others', '他人的特权'), -on(has('facultyPrivileges'), 4) - on(has('adminReserved'), 3)),
        f(l('Parking tickets', '停车罚单'), -on(has('enforcement'), 2)),
        f(l('Academic space shortfall', '教学用地短缺'), -shortfall * 2),
      ],
    },
    neighborhood: {
      base: 70,
      factors: [
        f(l('Commuters parked on their streets', '通勤车占满社区街道'), -spill * 75),
        f(l('Garage traffic', '停车楼车流'), -garages * 3 - lots * 0.5),
        f(L_CONG, -Math.max(0, cong - 45) * 0.15),
        f(l('Homes lost to campus expansion', '校园扩张拆掉的住宅'), -taken * 4),
        f(l('Students renting nearby houses', '学生租住周边房屋'), -beds * 2),
        f(l('Campus growth', '校园扩建'), -Math.min(8, s.counters.academicBuildingsAdded * 0.8)),
        f(l('Community benefits agreement', '社区利益协议'), on(has('communityFund'), 7)),
        f(l('Public green space', '公共绿地'), green),
        f(l('Shuttle and transit', '班车与公交'), on(has('shuttle'), 3) + on(has('transitSubsidy'), 2)),
        f(l('Shared parking', '共享停车'), on(has('sharedParking'), 4)),
      ],
    },
    president: {
      base: 57,
      factors: [
        f(l('Mood on and around campus', '校园内外的情绪'), (mood - 50) * 0.4),
        f(l('Academic space shortfall', '教学用地短缺'), -shortfall * 6),
        f(l('Medical center growth', '医学中心发展'), (countParcels(s, 'hospital') - 1) * 4),
        f(l('Reserves in the red', '储备金为负'), s.cash < 0 ? -12 : 0),
        f(l('Environmental reputation', '环保声誉'), s.year >= 1995 ? (s.ind.sustainability - 50) * 0.15 : 0),
        f(l('Reserved spaces for leadership', '领导专用车位'), on(has('adminReserved'), 4)),
      ],
    },
    cfo: {
      base: 52,
      factors: [
        f(l('Annual operating result', '年度运营结果'), clamp((net / (revenue + 60_000)) * 30, -24, 18)),
        f(l('Cash reserves', '现金储备'), clamp((s.cash - 600_000) / 160_000, -20, 14)),
        f(l('Debt burden', '债务负担'), -clamp((service / (revenue + 60_000)) * 24, 0, 24)),
        f(l('Deferred garage maintenance', '停车楼维护欠账'), -failing * 5),
      ],
    },
    hospital: {
      base: 62,
      factors: [
        f(l('Shift workers cannot find spaces', '轮班员工找不到车位'), -shortage * 40),
        f(l('Employee permit price', '医院员工停车证价格'), -Math.max(-0.6, hosGap) * 8),
        f(l('Congested emergency access', '急救通道拥堵'), -Math.max(0, cong - 45) * 0.3),
        f(l('No room for clinics', '诊疗空间不足'), -clinics * 9),
        f(l('Campus shuttle', '校园班车'), on(has('shuttle'), 5)),
        f(l('Leased patient spaces', '租用的病人车位'), on(!!s.flags.hospitalLease, 6)),
      ],
    },
    city: {
      base: 62,
      factors: [
        f(L_CONG, -Math.max(0, cong - 40) * 0.35),
        f(l('Overflow parking complaints', '溢出停车投诉'), -spill * 30),
        f(l('Tax base lost to expansion', '校园扩张侵蚀税基'), -taken * 3),
        f(l('Transit partnership', '公交合作'), on(has('transitPartnership'), 7) + on(has('transitSubsidy'), 3)),
        f(l('Community benefits agreement', '社区利益协议'), on(has('communityFund'), 4)),
        f(l('Residential permit district', '居民停车许可区'), on(!!s.flags.residentialPermits, 4)),
        f(l('Parking tax revenue', '停车税收入'), on(!!s.flags.parkingTax, 5)),
      ],
    },
  };
}

export function stakeholderTarget(x: { base: number; factors: Factor[] }): number {
  return clamp(x.base + x.factors.reduce((sum, q) => sum + q.value, 0));
}

export const sustainabilityTarget = (s: GameState): number => {
  const tdm = Math.min(6, TDM_COMMITMENTS.filter((id) => hasCommitment(s, id)).length);
  return (
    88 -
    s.ind.autoDependence * 0.65 +
    countParcels(s, 'green') * 1.5 -
    (countParcels(s, 'lot') + countParcels(s, 'garage') * 2) * 1.3 +
    tdm * 4 +
    (s.flags.climatePlan ? 5 : 0) +
    (s.flags.solarCanopy ? 6 : 0)
  );
};

/** Political capital earned per turn from the trust of everyone who can say no. */
export function capitalIncome(s: GameState): number {
  const avg = STAKEHOLDERS.reduce((sum, w) => sum + standing(s, w), 0) / STAKEHOLDERS.length;
  return Math.round(clamp(20 + (avg - 50) * 0.5, 6, 36));
}

// ---------------------------------------------------------------------------
// Approval
// ---------------------------------------------------------------------------

export type Body = 'office' | 'board' | 'senate' | 'council';

export const BODIES: Record<Body, { name: L; members: Partial<Record<StakeholderId, number>>; concession: L; concessionNote: L }> = {
  office: {
    name: l('Your own authority', '你的职权范围'),
    members: {},
    concession: l('', ''),
    concessionNote: l('', ''),
  },
  board: {
    name: l('Board of Trustees', '校董会'),
    members: { president: 0.4, cfo: 0.4, faculty: 0.2 },
    concession: l('Add an independent cost review', '增加独立成本审查'),
    concessionNote: l('Trustees trust the numbers more when someone else checks them.', '有第三方核对，校董们会更信任这些数字。'),
  },
  senate: {
    name: l('University Senate', '大学评议会'),
    members: { faculty: 0.55, students: 0.45 },
    concession: l('Fund hardship waivers', '设立困难减免基金'),
    concessionNote: l('Low-wage staff and students on aid are exempted.', '低薪员工和受资助学生可获豁免。'),
  },
  council: {
    name: l('City Council', '市议会'),
    members: { city: 0.5, neighborhood: 0.5 },
    concession: l('Attach a community benefits package', '附加社区利益方案'),
    concessionNote: l('Street trees, local hiring and relocation support.', '行道树、本地招聘和搬迁补助。'),
  },
};

type Stance = number | ((s: GameState) => number);
interface GovRule {
  body: Body;
  /** Political capital spent even when everyone agrees. */
  capital: number;
  stance: Partial<Record<StakeholderId, Stance>>;
}

/** How the CFO sees new borrowing, given what is already owed. */
const borrowing = (s: GameState) => {
  const owed = s.debts.reduce((sum, d) => sum + outstanding(d), 0);
  return clamp(0.6 - owed / 900_000 - (s.cash < 300_000 ? 0.8 : 0), -2, 1);
};
const motorAge = (s: GameState) => (s.year < 1970 ? 1 : s.year < 2000 ? 0.4 : -0.6);

export const GOVERNANCE: Record<string, GovRule> = {
  price_up_10: { body: 'office', capital: 4, stance: { cfo: 1, faculty: -0.5, students: -0.5 } },
  price_up_25: { body: 'senate', capital: 6, stance: { cfo: 1.5, faculty: -0.7, students: -0.6, hospital: -0.5 } },
  price_up_50: { body: 'senate', capital: 10, stance: { cfo: 1.5, faculty: -1.6, students: -1.4, hospital: -1 } },
  price_down: { body: 'office', capital: 2, stance: { cfo: -1.5, faculty: 1, students: 1, hospital: 0.5 } },
  set_permits: { body: 'office', capital: 4, stance: {} },
  differentiated: { body: 'senate', capital: 4, stance: { cfo: 1, faculty: -0.3, students: 0.8 } },

  build_lot: { body: 'office', capital: 4, stance: { faculty: 1, neighborhood: -0.5, students: -0.3 } },
  build_garage: {
    body: 'board', capital: 7,
    stance: { president: motorAge, cfo: borrowing, faculty: 1.5, hospital: 0.8, city: -0.6, neighborhood: -1.2, students: -0.3 },
  },
  renovate: { body: 'office', capital: 2, stance: { cfo: -0.2, faculty: 0.5 } },
  convert_academic: { body: 'board', capital: 6, stance: { president: 2, cfo: 0.4, faculty: -0.4, students: 0.6 } },
  convert_green: { body: 'board', capital: 6, stance: { president: 0.7, cfo: -0.3, faculty: -0.8, students: 1.5, neighborhood: 1.2 } },
  clear_parking: { body: 'board', capital: 6, stance: { president: 0.4, cfo: 0.2, faculty: -1.2, students: 0.3, neighborhood: 0.6 } },
  build_academic: { body: 'board', capital: 3, stance: { president: 2, cfo: 0.3, faculty: 1, students: 0.6 } },
  build_commons: { body: 'board', capital: 4, stance: { president: 1, cfo: -0.4, faculty: 0.3, students: 2 } },
  build_housing: { body: 'board', capital: 5, stance: { president: 0.8, cfo: borrowing, students: 2, neighborhood: 0.8, city: 0.8 } },
  expand_hospital: { body: 'board', capital: 6, stance: { president: 1.6, cfo: (s) => borrowing(s) + 0.4, hospital: 2, faculty: 0.2, neighborhood: -0.8 } },
  create_green: { body: 'office', capital: 2, stance: { students: 1, neighborhood: 1, cfo: -0.3 } },
  acquire_land: {
    body: 'council', capital: 10,
    // Redevelopment powers were easy to use before residents won a seat at the table.
    stance: { president: 1.2, cfo: -0.6, city: (s) => (s.year < 1968 ? 1.4 : -0.6), neighborhood: (s) => (s.year < 1968 ? -1.2 : -2) },
  },
  acquire_railyard: { body: 'council', capital: 6, stance: { president: 1, cfo: -0.8, city: 1.6, neighborhood: 0.6 } },
  pedestrian_core: { body: 'council', capital: 7, stance: { city: (s) => (s.year < 1985 ? -0.6 : 0.5), neighborhood: 0.3, students: 1.8, faculty: -1, president: 0.3 } },
  solar_canopy: { body: 'office', capital: 2, stance: { cfo: -0.2, students: 0.8, president: 0.6 } },

  transit_subsidy: { body: 'office', capital: 3, stance: { cfo: -0.5, students: 1.2, city: 1 } },
  transit_partnership: { body: 'council', capital: 4, stance: { city: 1.8, neighborhood: 1, cfo: -0.8, students: 1 } },
  bike_infra: { body: 'office', capital: 3, stance: { students: 1.2, city: 0.6 } },
  shuttle: { body: 'office', capital: 3, stance: { students: 1, hospital: 1, neighborhood: 0.6, cfo: -0.5 } },
  carpool: { body: 'office', capital: 2, stance: { faculty: 0.2 } },
  cash_out: { body: 'office', capital: 4, stance: { faculty: 0.8, cfo: -0.6 } },
  telework: { body: 'board', capital: 5, stance: { president: (s) => (s.year < 2020 ? -0.8 : 0), cfo: 0.6, faculty: 1.4, city: 0.4 } },

  committee: { body: 'office', capital: 0, stance: { faculty: 0.5, students: 0.3, neighborhood: 0.4 } },
  faculty_privileges: { body: 'office', capital: 3, stance: { faculty: 2, students: -1, cfo: -1.2 } },
  admin_reserved: { body: 'office', capital: 4, stance: { president: 1.5, students: -1, faculty: -0.6 } },
  enforcement: { body: 'office', capital: 4, stance: { cfo: 1, neighborhood: 1, students: -1, faculty: -0.6 } },
  shared_parking: { body: 'office', capital: 2, stance: { hospital: 0.5, neighborhood: 0.5 } },
  community_fund: { body: 'office', capital: 0, stance: { neighborhood: 1.5, city: 1, cfo: -0.6 } },

  end_facultyPrivileges: { body: 'senate', capital: 8, stance: { faculty: -1.6, students: 1.4, cfo: 1.4 } },
};
const DEFAULT_RULE: GovRule = { body: 'office', capital: 3, stance: {} };

export interface Approval {
  body: Body;
  /** 0–100 vote; 50 carries. */
  score: number;
  passes: boolean;
  /** Too unpopular to be put to a vote at any price. */
  dead: boolean;
  /** Political capital this proposal will cost, including any lobbying to close the gap. */
  capital: number;
  lobbying: number;
  stances: { who: StakeholderId; value: number }[];
}

export const CONCESSION_UPLIFT = 16;

/** Predict exactly how a proposal will fare. Deterministic: what the interface shows is what happens. */
export function approvalFor(s: GameState, ruleId: string, concession = false): Approval {
  const rule = GOVERNANCE[ruleId] ?? DEFAULT_RULE;
  const at = (who: StakeholderId) => {
    const v = rule.stance[who];
    return typeof v === 'function' ? v(s) : v ?? 0;
  };
  const members = Object.entries(BODIES[rule.body].members) as [StakeholderId, number][];
  let score = 100;
  if (members.length > 0) {
    score = 50 + members.reduce((sum, [who, w]) => sum + w * (at(who) * 18 + (standing(s, who) - 50) * 0.6), 0);
    if (rule.body === 'council') score += s.rules.cityBias ?? 0;
    if (concession) score += CONCESSION_UPLIFT;
  }
  score = Math.round(clamp(score));
  const gap = Math.max(0, 50 - score);
  const lobbying = Math.ceil(gap * 0.7);
  const stances = STAKEHOLDERS.map((who) => ({ who, value: at(who) })).filter((x) => Math.abs(x.value) >= 0.25);
  return { body: rule.body, score, passes: gap === 0, dead: score < 12, capital: rule.capital + lobbying, lobbying, stances };
}

/** What attaching the body's concession costs. */
export const concessionCost = (projectCost: number) => Math.max(40_000, Math.round(projectCost * 0.12));

// ---------------------------------------------------------------------------
// Negotiation: public pledges
// ---------------------------------------------------------------------------

export const MAX_PLEDGES = 2;
export const PLEDGE_TURNS = 2;

export const PLEDGES: Record<StakeholderId, { promise: L; kept: (s: GameState) => boolean }> = {
  president: {
    promise: l('No academic space shortfall', '不出现教学用地短缺'),
    kept: (s) => academicShortfall(s) === 0,
  },
  cfo: {
    promise: l('Parking operations break even', '停车运营收支平衡'),
    kept: (s) => s.lastNetRevenue >= 0,
  },
  faculty: {
    promise: l('Parking shortage under 5%', '停车短缺低于5%'),
    kept: (s) => shortageCars(s) <= s.demand * 0.05,
  },
  students: {
    promise: l('Three alternatives to driving in operation', '至少三项替代驾车的项目在运行'),
    kept: (s) => TDM_COMMITMENTS.filter((id) => hasCommitment(s, id)).length >= 3,
  },
  hospital: {
    promise: l('Enough medical floors, and shift workers can park', '诊疗空间充足，轮班员工有车位'),
    kept: (s) => countParcels(s, 'hospital') >= medicalNeed(s) && shortageCars(s) <= s.demand * 0.1,
  },
  city: {
    promise: l('Congestion below 50', '拥堵指数低于50'),
    kept: (s) => congestion(s) < 50,
  },
  neighborhood: {
    promise: l('Fewer than 40 commuter cars on residential streets', '居民街道上的通勤车少于40辆'),
    kept: (s) => shortageCars(s) * spillMitigation(s) < 40,
  },
};

export function pledgeBlocker(s: GameState, who: StakeholderId): L | null {
  if (s.phase !== 'briefing') return l('Only between turns', '只能在回合之间谈判');
  if (s.pledges.some((p) => p.who === who)) return l('Pledge already in force', '承诺已在履行中');
  if (s.pledges.length >= MAX_PLEDGES) return l('Two pledges is all anyone will believe', '同时只能有两项承诺，再多没人信');
  if (s.year + PLEDGE_TURNS * 5 > s.endYear) return l('Too late in your tenure', '任期将尽，来不及兑现');
  return null;
}
