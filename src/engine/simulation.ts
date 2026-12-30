/**
 * Turn engine. Pure functions: each takes a GameState and returns a new one.
 *
 * Turn sequence:
 *   briefing --submitPolicies()--> event --resolveEvent()--> report --nextTurn()--> briefing ... ended
 *
 * The travel model lives in travel.ts, money in finance.ts, and politics in governance.ts. This file
 * sequences them. Induced demand is a stock that moves 40% per turn toward 35% of spare capacity, so
 * new supply raises demand gradually rather than one-for-one. Abundant, cheap parking also raises
 * automobile dependence, which raises the car share in later turns (the slow channel).
 */
import { eraFor, TURN_YEARS, turnLength } from './eras';
import { getEvent, EVENTS } from './events';
import { annualFinancials } from './finance';
import { capitalIncome, PLEDGE_TURNS, pledgeBlocker, PLEDGES, STAKEHOLDER_INFO, stakeholderFactors, STAKEHOLDERS, stakeholderTarget, sustainabilityTarget } from './governance';
import { academicShortfall } from './land';
import { getPolicy, isEraAvailable, parseAction, quoteAction, TDM_COMMITMENTS } from './policies';
import { hashPick, nextRandom } from './rng';
import { snapshot } from './scenarios';
import { adjustStanding, C, capacity, clamp, cloneState, countParcels, findParcel, hasCommitment, removeCommitment, setParcel, standing } from './state';
import { concatL, joinL, l } from './text';
import { averagePayment, computeDemand, GROUPS, spillMitigation } from './travel';
import type { EventDef, GameState, HistoryEntry, L, Reaction, StakeholderId } from './types';

/** Lowest permit rate, as a share of the base price, the CFO allows any category once credit runs out. */
export const EMERGENCY_MIN_RATE = 0.5;

const HALL_NAMES: L[] = [
  l('Hargrove Hall', '哈格罗夫楼'),
  l('the Whitcombe Laboratories', '惠特科姆实验室'),
  l('Delacroix Hall', '德拉克鲁瓦楼'),
  l('the Center for Interdisciplinary Synergy', '跨学科协同中心'),
  l('Bramwell Library Annex', '布拉姆韦尔图书馆附楼'),
  l('the Ostrander Institute', '奥斯特兰德研究所'),
  l('Quill Hall', '奎尔楼'),
  l('the Halvorsen Life Sciences Building', '哈尔沃森生命科学楼'),
  l('Fenwick Hall', '芬威克楼'),
  l('the Center for Advanced Studies of Studies', '研究之研究高等中心'),
];

// ---------------------------------------------------------------------------
// Phase transitions
// ---------------------------------------------------------------------------

/** Take the agenda through approval and carry out what passes, then draw the turn's event. */
export function submitPolicies(prev: GameState, actions: string[]): GameState {
  if (prev.phase !== 'briefing') throw new Error(`Cannot submit policies during phase ${prev.phase}`);
  const s = cloneState(prev);
  s.turnNotes = [];
  s.turnLog = [];
  s.sites = [];
  s.bridge = { opening: s.cash, capital: 0, grants: 0, event: 0, operating: 0, closing: s.cash };
  const uses = new Map(s.parcels.map((p) => [p.id, `${p.type}${p.since}`]));
  const applied: string[] = [];
  for (const action of actions.slice(0, 3)) {
    const p = getPolicy(action);
    if (!p || !isEraAvailable(p, s.year)) continue;
    const { arg } = parseAction(action);
    const reason = p.unavailable?.(s, arg);
    if (reason) {
      s.turnNotes.push(l(`${p.name.en} could not proceed: ${reason.en}.`, `${p.name.zh}未能实施：${reason.zh}。`));
      continue;
    }
    const { cost, approval } = quoteAction(s, action)!;
    if (cost > 0 && s.cash + C.CREDIT_LINE < cost) {
      s.turnNotes.push(l(`${p.name.en} was abandoned for lack of funds.`, `${p.name.zh}因资金不足而放弃。`));
      continue;
    }
    if (approval.dead || s.politicalCapital < approval.capital) {
      s.turnNotes.push(l(`${p.name.en} was voted down.`, `${p.name.zh}在表决中被否决。`));
      continue;
    }
    s.politicalCapital -= approval.capital;
    s.cash -= cost;
    s.bridge.capital += cost;
    const before = s.cash;
    s.turnLog.push(p.apply(s, arg));
    s.bridge.grants += s.cash - before;
    applied.push(action);
  }
  s.sites = s.parcels.filter((p) => uses.get(p.id) !== `${p.type}${p.since}`).map((p) => p.id);
  s.pendingActions = applied;
  s.pendingEventId = drawEvent(s);
  s.phase = 'event';
  return s;
}

/** Make a public promise: political capital now, judged two turns later. */
export function makePledge(prev: GameState, who: StakeholderId): GameState {
  if (pledgeBlocker(prev, who)) return prev;
  const s = cloneState(prev);
  s.pledges.push({ who, madeYear: s.year, dueTurn: s.turn + PLEDGE_TURNS });
  s.politicalCapital = clamp(s.politicalCapital + 12);
  adjustStanding(s, who, 5);
  return s;
}

/** Where the numbers land if the agenda passes and nothing unexpected happens. Does not consume RNG. */
export function forecast(prev: GameState, actions: string[]): GameState {
  const s = submitPolicies(prev, actions);
  s.pendingEventId = null;
  return resolveEvent(s, 0);
}

function eventWeight(e: EventDef, s: GameState): number {
  const w = typeof e.weight === 'function' ? e.weight(s) : e.weight ?? 1;
  return Number.isFinite(w) && w > 0 ? w : 0;
}

export function eligibleEvents(s: GameState): EventDef[] {
  const era = eraFor(s.year).id;
  return EVENTS.filter(
    (e) => e.eras.includes(era) && !s.usedEvents.includes(e.id) && (e.condition ? e.condition(s) : true),
  );
}

/** Weighted draw from eligible events using the seeded RNG. Mutates rngState. */
export function drawEvent(s: GameState): string | null {
  let pool = eligibleEvents(s).filter((e) => eventWeight(e, s) > 0);
  if (pool.length === 0) {
    // Fallback: any unused event whose conditions hold, regardless of era.
    pool = EVENTS.filter((e) => !s.usedEvents.includes(e.id) && (e.condition ? e.condition(s) : true) && !e.eras.includes('modern'));
  }
  if (pool.length === 0) return null;
  const weights = pool.map((e) => Math.max(0.01, eventWeight(e, s)));
  const total = weights.reduce((a, b) => a + b, 0);
  const r = nextRandom(s.rngState);
  s.rngState = r.state;
  let x = r.value * total;
  for (let i = 0; i < pool.length; i++) {
    x -= weights[i];
    if (x <= 0) return pool[i].id;
  }
  return pool[pool.length - 1].id;
}

/** Resolve the pending event with the chosen option, then simulate the period. */
export function resolveEvent(prev: GameState, choiceIndex: number): GameState {
  if (prev.phase !== 'event') throw new Error(`Cannot resolve event during phase ${prev.phase}`);
  const s = cloneState(prev);
  let eventRecord: HistoryEntry['event'];
  const ev = s.pendingEventId ? getEvent(s.pendingEventId) : undefined;
  if (ev) {
    let idx = Math.max(0, Math.min(ev.choices.length - 1, Math.floor(choiceIndex) || 0));
    if (ev.choices[idx].unavailable?.(s)) {
      idx = ev.choices.findIndex((c) => !c.unavailable?.(s));
      if (idx < 0) idx = 0;
    }
    const choice = ev.choices[idx];
    const before = s.cash;
    const frag = choice.apply(s);
    s.bridge.event = s.cash - before;
    s.usedEvents.push(ev.id);
    eventRecord = { id: ev.id, title: ev.title, choice: frag };
  }
  return simulatePeriod(s, eventRecord);
}

/** Advance from the report screen to the next briefing (or the end). */
export function nextTurn(prev: GameState): GameState {
  if (prev.phase !== 'report') return prev;
  const s = cloneState(prev);
  s.phase = s.year >= s.endYear ? 'ended' : 'briefing';
  s.pendingActions = [];
  s.pendingEventId = null;
  return s;
}

/** Convenience for tests and autoplay: run one full turn. */
export function playTurn(s: GameState, actions: string[], eventChoice = 0): GameState {
  return nextTurn(resolveEvent(submitPolicies(s, actions), eventChoice));
}

// ---------------------------------------------------------------------------
// Period simulation
// ---------------------------------------------------------------------------

function simulatePeriod(s: GameState, eventRecord: HistoryEntry['event']): GameState {
  const before = s.stats[s.stats.length - 1];
  const era = eraFor(s.year);
  const years = turnLength(s.year, s.endYear);
  const scale = years / 5;
  const startYear = s.year;

  // 1. Exogenous change: population and regional transit.
  s.popIndex *= Math.pow(era.growth, scale);
  s.transitQuality = clamp(s.transitQuality + (era.transitDrift + (hasCommitment(s, 'transitPartnership') ? 5 : 0)) * scale);
  s.sites = [];
  for (const c of s.commitments) c.turnsActive++;

  // 2. Academic growth claims land (opportunity cost of parking).
  if (academicShortfall(s) > 0) {
    const p = findParcel(s, ['vacant', 'green']);
    if (p) {
      const wasGreen = p.type === 'green';
      const hall = hashPick(HALL_NAMES, `${s.seed}-${s.year}-hall`);
      setParcel(p, 'academic', s.year, hall);
      s.counters.academicBuildingsAdded++;
      if (wasGreen) {
        s.ind.sustainability = clamp(s.ind.sustainability - 3);
        s.ind.students = clamp(s.ind.students - 2);
        s.turnNotes.push(l(`With no vacant land left, ${hall.en} was built on a campus green.`, `由于没有空地，${hall.zh}建在了校园草坪上。`));
      } else {
        s.turnNotes.push(l(`The university built ${hall.en} on vacant land.`, `学校在空地上建起了${hall.zh}。`));
      }
    }
  }
  const shortfall = academicShortfall(s);
  if (shortfall > 0) {
    s.counters.academicShortfallTurns++;
    s.turnNotes.push(
      l(
        `Academic space shortfall: ${shortfall} parcel${shortfall > 1 ? 's' : ''}. Departments are holding seminars in the parking office.`,
        `教学用地缺口：${shortfall}块地。各院系只好在停车办公室里上研讨课。`,
      ),
    );
  }

  // 3. Demand, capacity, occupancy.
  const demand = computeDemand(s);
  const cap = capacity(s);
  const occupied = Math.min(cap, demand);
  const shortageRatio = demand > 0 ? Math.max(0, demand - cap) / demand : 0;
  const vacancyRatio = cap > 0 ? Math.max(0, cap - demand) / cap : 0;
  s.demand = demand;

  // Induced demand stock moves gradually toward a share of spare capacity.
  const rawDemand = demand - s.inducedDemand;
  const inducedTarget = 0.35 * Math.max(0, cap - rawDemand);
  s.inducedDemand = Math.max(0, s.inducedDemand + 0.4 * (inducedTarget - s.inducedDemand));

  // 4. Finances.
  const fin = annualFinancials(s, demand, years);
  s.cash += fin.net * years;
  s.lastNetRevenue = fin.net;
  s.lastFinancials = fin;
  s.bridge.operating = fin.net * years;
  s.bridge.closing = s.cash;

  // 5. Political equilibrium: every index drifts 35% toward a target built from named factors.
  const a = s.ind.autoDependence;
  const lots = countParcels(s, 'lot');
  const garages = countParcels(s, 'garage');
  const tdmCount = Math.min(6, TDM_COMMITMENTS.filter((id) => hasCommitment(s, id)).length);
  const effPrice = averagePayment(s);
  const spill = shortageRatio * spillMitigation(s);
  const pull = 0.35 * Math.min(1, scale + 0.2);
  const factors = stakeholderFactors(s, fin);
  for (const who of STAKEHOLDERS) adjustStanding(s, who, pull * (stakeholderTarget(factors[who]) - standing(s, who)));
  s.ind.sustainability = clamp(s.ind.sustainability + pull * (sustainabilityTarget(s) - s.ind.sustainability));

  // 6. Automobile dependence: abundant cheap parking breeds driving; scarcity and TDM reduce it.
  const supplyTerm = cap >= demand ? Math.min(4, (cap / Math.max(1, demand) - 1) * 12) : -Math.min(3, shortageRatio * 8);
  const priceTerm = clamp((100 - effPrice) / 40, -3, 2);
  const tdmTerm =
    (hasCommitment(s, 'transitSubsidy') ? 1.5 * (s.transitQuality / 70) : 0) +
    (hasCommitment(s, 'bikeInfra') ? 1 : 0) +
    (hasCommitment(s, 'shuttle') ? 1 : 0) +
    (hasCommitment(s, 'carpool') ? 0.5 : 0) +
    (hasCommitment(s, 'cashOut') ? 1.5 : 0);
  const rawAuto = (era.autoDrift + supplyTerm + priceTerm - tdmTerm + garages * 0.3) * scale;
  // Soft bounds: change slows as dependence approaches 0 or 100 (habits and holdouts).
  const autoDelta = rawAuto > 0 ? rawAuto * Math.min(1, (100 - a) / 50) : rawAuto * Math.min(1, a / 40);
  s.ind.autoDependence = clamp(s.ind.autoDependence + autoDelta);

  // 7. Institutional inertia: auto infrastructure and entitlements accumulate; it decays otherwise.
  const inertiaDelta =
    (garages * 0.8 +
      lots * 0.25 +
      (hasCommitment(s, 'facultyPrivileges') ? 1.5 : 0) +
      (hasCommitment(s, 'adminReserved') ? 0.5 : 0) -
      1.2 -
      tdmCount * 0.6) *
    scale;
  s.ind.inertia = clamp(s.ind.inertia + inertiaDelta);

  // 8. Aging and debt.
  for (const p of s.parcels) {
    if (p.type === 'garage') {
      const was = p.condition;
      // Solar canopies keep weather off the top deck.
      p.condition = clamp(p.condition - C.GARAGE_DECAY_PER_TURN * scale * (s.flags.solarCanopy ? 0.75 : 1));
      if (was >= 40 && p.condition < 40) {
        s.turnNotes.push(
          l(
            `${p.name?.en ?? 'A garage'} has deteriorated; capacity reduced and maintenance doubled.`,
            `${p.name?.zh ?? '一座停车楼'}已经老化：容量下降，维护费翻倍。`,
          ),
        );
      }
    }
  }
  for (const d of s.debts) d.turnsRemaining--;
  s.debts = s.debts.filter((d) => d.turnsRemaining > 0);
  // Temporary capacity arrangements expire.
  s.bonusCapacity = Math.round(s.bonusCapacity * 0.5);
  if (s.bonusCapacity < 10) s.bonusCapacity = 0;

  // Past the credit line, the CFO takes the wheel: prices rise whether you like it or not.
  if (s.cash < -C.CREDIT_LINE) {
    s.price = Math.round(s.price * 1.25);
    if (hasCommitment(s, 'facultyPrivileges')) removeCommitment(s, 'facultyPrivileges');
    // A zero (or token) category rate would cancel out any increase in the base price.
    for (const g of GROUPS) s.permits[g] = Math.max(EMERGENCY_MIN_RATE, s.permits[g]);
    s.politicalCapital = clamp(s.politicalCapital - 10);
    adjustStanding(s, 'cfo', -8);
    adjustStanding(s, 'faculty', -6);
    s.turnNotes.push(
      l(
        `The credit line is exhausted. The CFO imposed emergency pricing: permits rise 25% to $${s.price}, and every category pays at least half that.`,
        `信贷额度已经用尽。首席财务官实施紧急定价：停车证上涨25%至$${s.price}，每一类人员至少支付半价。`,
      ),
    );
  }

  // 9. Outcome notes.
  if (shortageRatio > 0.05) {
    const gap = Math.round(demand - cap);
    s.turnNotes.push(
      l(
        `Parking shortage: ${gap} more cars than spaces.${spill > 0.1 ? ' Neighborhood streets absorbed the overflow.' : ''}`,
        `停车短缺：车辆比车位多${gap}辆。${spill > 0.1 ? '多出来的车停进了周边社区的街道。' : ''}`,
      ),
    );
  } else if (vacancyRatio > 0.2) {
    const v = Math.round(vacancyRatio * 100);
    s.turnNotes.push(
      l(
        `${v}% of spaces sat empty, generating maintenance costs and induced demand.`,
        `${v}%的车位空置，既产生维护成本，又诱发新的需求。`,
      ),
    );
  }
  if (s.cash < 0) {
    s.turnNotes.push(l('Cash reserves are negative; the department is borrowing at 4% interest.', '现金储备为负，部门正以4%的利率借款。'));
  }

  // 10. Pledges fall due, and trust turns into political capital.
  for (const pl of s.pledges.filter((x) => x.dueTurn <= s.turn + 1)) {
    const who = STAKEHOLDER_INFO[pl.who].name;
    const { promise, kept } = PLEDGES[pl.who];
    if (kept(s)) {
      adjustStanding(s, pl.who, 8);
      s.politicalCapital = clamp(s.politicalCapital + 6);
      s.turnNotes.push(l(`Pledge kept to the ${who.en}: ${promise.en.toLowerCase()}.`, `兑现了对${who.zh}的承诺：${promise.zh}。`));
    } else {
      adjustStanding(s, pl.who, -14);
      s.politicalCapital = clamp(s.politicalCapital - 14);
      s.turnNotes.push(l(`Pledge broken to the ${who.en}: ${promise.en.toLowerCase()}.`, `违背了对${who.zh}的承诺：${promise.zh}。`));
    }
  }
  s.pledges = s.pledges.filter((x) => x.dueTurn > s.turn + 1);
  s.politicalCapital = clamp(s.politicalCapital + Math.round(capitalIncome(s) * (years / TURN_YEARS)));

  // 11. History and advance.
  const endYear = startYear + years;
  const historyText = composeHistory(s, startYear, endYear, eventRecord, { shortageRatio, vacancyRatio, occupied, cap });
  s.history.push({
    year: startYear,
    endYear,
    era: era.id,
    text: historyText,
    actions: [...s.pendingActions],
    event: eventRecord,
    tags: tagsFor(s),
  });

  s.year = endYear;
  s.turn++;
  const after = snapshot(s);
  s.stats.push(after);
  const reactions: Reaction[] = STAKEHOLDERS.map((who) => {
    const from = before[who];
    const to = after[who];
    const ranked = [...factors[who].factors].sort((x, y) => (to >= from ? y.value - x.value : x.value - y.value));
    const top = ranked[0];
    // When no current condition explains the move, an earlier shock is wearing off.
    const explains = to >= from ? top.value >= 0.5 : top.value <= -0.5;
    return { who, from, to, reason: explains ? top.label : l('Earlier feelings fading', '此前的情绪逐渐淡去') };
  });
  s.lastReport = {
    year: startYear,
    endYear,
    before,
    after,
    notes: [...s.turnNotes],
    historyText,
    annual: fin,
    bridge: { ...s.bridge },
    reactions,
  };
  s.phase = 'report';
  return s;
}

function tagsFor(s: GameState): string[] {
  const tags: string[] = [];
  for (const id of s.pendingActions) {
    const p = getPolicy(id);
    if (p) tags.push(p.category);
  }
  return Array.from(new Set(tags));
}

const CLOSERS: L[] = [
  l('The Board characterized the outcome as a temporary response to long-term demand.', '校董会称这一结果是应对长期需求的临时举措。'),
  l('A follow-up study was commissioned.', '校方又委托了一项后续研究。'),
  l('The Faculty Senate reserved the right to be upset later.', '教授评议会保留日后不满的权利。'),
  l('The Planning Department filed a memorandum that nobody read.', '规划部门提交了一份没人读的备忘录。'),
  l('The Parking Office described the period as "operationally eventful."', '停车办公室称这一时期“运营上颇为多事”。'),
  l('The student newspaper ran a cartoon that the administration pretended not to see.', '学生报刊登了一幅漫画，校方假装没看见。'),
  l('Trustees praised the decision without asking what it was.', '校董们对这项决定赞不绝口，却没人问它是什么。'),
];

function composeHistory(
  s: GameState,
  start: number,
  end: number,
  eventRecord: HistoryEntry['event'],
  o: { shortageRatio: number; vacancyRatio: number; occupied: number; cap: number },
): L {
  const parts: L[] = [];
  if (s.turnLog.length > 0) {
    const acts = joinL(s.turnLog);
    parts.push(l(`The administration ${acts.en}.`, `校方${acts.zh}。`));
  } else {
    parts.push(l('The administration took no formal action, citing the need for further study.', '校方以“需要进一步研究”为由，未采取任何正式行动。'));
  }
  if (eventRecord) {
    parts.push(
      l(
        `Confronted with "${eventRecord.title.en}", the university ${eventRecord.choice.en}.`,
        `面对“${eventRecord.title.zh}”，校方${eventRecord.choice.zh}。`,
      ),
    );
  }
  if (o.shortageRatio > 0.15) {
    const pct = Math.round(o.shortageRatio * 100);
    parts.push(
      l(
        `Demand exceeded supply by ${pct}%, and commuters colonized the surrounding streets.`,
        `需求超出供给${pct}%，通勤者占领了周边街道。`,
      ),
    );
  } else if (o.vacancyRatio > 0.25) {
    const pct = Math.round(o.vacancyRatio * 100);
    parts.push(
      l(
        `Roughly ${pct}% of spaces stood empty, a fact the Board attributed to "future growth."`,
        `约${pct}%的车位空置，校董会将其归因于“未来增长”。`,
      ),
    );
  } else {
    const occ = o.cap > 0 ? Math.round((o.occupied / o.cap) * 100) : 0;
    parts.push(l(`Occupancy stood near ${occ}%.`, `车位占用率约为${occ}%。`));
  }
  parts.push(hashPick(CLOSERS, `${s.seed}-${start}`));
  const body = concatL(parts, ' ', '');
  return l(`${start}–${end} — ${body.en}`, `${start}–${end}年 —— ${body.zh}`);
}
