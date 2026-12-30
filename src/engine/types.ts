// Core type definitions for the University Parking Tycoon simulation.
// All simulation logic lives in src/engine and is independent of React.

/** Supported interface languages. */
export type Lang = 'en' | 'zh';

/** A bilingual text value. All player-facing text produced by the engine uses this type. */
export interface L {
  en: string;
  zh: string;
}

export type EraId = 'postwar' | 'expansion' | 'institutional' | 'reform' | 'modern';

export type ParcelType = 'academic' | 'lot' | 'garage' | 'green' | 'vacant' | 'housing' | 'hospital';

/** Permit categories. Each has its own price, price sensitivity and access to alternatives. */
export type GroupId = 'faculty' | 'staff' | 'students' | 'visitors' | 'hospital';

/** Institutional actors with distinct objectives. */
export type StakeholderId = 'president' | 'cfo' | 'faculty' | 'students' | 'hospital' | 'city' | 'neighborhood';

export type ScenarioId = 'postwar' | 'expansion1970' | 'austerity1990' | 'multimodal2010' | 'hybrid2020';

export interface Parcel {
  id: number;
  type: ParcelType;
  /** Year the current use was established (for map labels and garage age). */
  since: number;
  /** Structural condition 0–100; only meaningful for garages. */
  condition: number;
  /** Optional display name (garages get named after donors, naturally). */
  name?: L;
  /** Architectural identity for named historic buildings; newer ones derive it from their year. */
  variant?: string;
}

export type CommitmentId =
  | 'transitSubsidy'
  | 'bikeInfra'
  | 'shuttle'
  | 'carpool'
  | 'cashOut'
  | 'facultyPrivileges'
  | 'adminReserved'
  | 'enforcement'
  | 'sharedParking'
  | 'differentiatedPricing'
  | 'transitPartnership'
  | 'pedestrianCore'
  | 'telework'
  | 'communityFund';

export interface Commitment {
  id: CommitmentId;
  since: number;
  /** Turns this commitment has been active; builds legacy / entitlement. */
  turnsActive: number;
}

export interface Debt {
  label: L;
  annualPayment: number;
  turnsRemaining: number;
  /** Coupon rate of the bond issue (absent on debts from older saves). */
  rate?: number;
}

/** Numeric indicators shown on the dashboard. 0–100 scales unless noted. */
export interface Indicators {
  faculty: number;
  students: number;
  neighborhood: number;
  sustainability: number;
  autoDependence: number;
  inertia: number;
}

export interface Snapshot {
  year: number;
  capacity: number;
  demand: number;
  occupied: number;
  price: number;
  cash: number;
  netRevenue: number;
  faculty: number;
  students: number;
  neighborhood: number;
  sustainability: number;
  autoDependence: number;
  inertia: number;
  academicLand: number;
  congestion: number;
  driveShare: number;
  spillover: number;
  debt: number;
  president: number;
  cfo: number;
  hospital: number;
  city: number;
  politicalCapital: number;
}

/** Relations with institutional actors outside the original three constituencies (0–100). */
export interface Relations {
  president: number;
  cfo: number;
  hospital: number;
  city: number;
}

/** A public promise made in negotiation, judged when it falls due. */
export interface Pledge {
  who: StakeholderId;
  madeYear: number;
  dueTurn: number;
}

/** Institutional constraints that come with a scenario. */
export interface Rules {
  /** Maximum capital projects per turn. */
  capitalPerTurn?: number;
  /** Shift applied to every city council vote. */
  cityBias?: number;
}

/** Every dollar that moved during a turn; opening + all lines = closing. */
export interface CashBridge {
  opening: number;
  capital: number;
  grants: number;
  event: number;
  operating: number;
  closing: number;
}

export interface Reaction {
  who: StakeholderId;
  from: number;
  to: number;
  reason: L;
}

export interface HistoryEntry {
  year: number;
  endYear: number;
  era: EraId;
  text: L;
  /** Policy ids applied this turn (rendered with localized names). */
  actions: string[];
  event?: { id: string; title: L; choice: L };
  tags: string[];
}

export interface Counters {
  lotsBuilt: number;
  garagesBuilt: number;
  conversionsToAcademic: number;
  conversionsToGreen: number;
  committees: number;
  priceIncreases: number;
  priceCuts: number;
  tdmAdopted: number;
  programsTerminated: number;
  donorGarages: number;
  academicBuildingsAdded: number;
  academicShortfallTurns: number;
}

export type Phase = 'briefing' | 'event' | 'report' | 'ended';

export interface TurnReport {
  year: number;
  endYear: number;
  before: Snapshot;
  after: Snapshot;
  notes: L[];
  historyText: L;
  annual: FinancialBreakdown;
  bridge: CashBridge;
  reactions: Reaction[];
}

export interface FinancialBreakdown {
  permitRevenue: number;
  /** Net rent from residences and transfers from the medical center. */
  otherIncome: number;
  operatingCost: number;
  maintenanceCost: number;
  programCost: number;
  debtService: number;
  interest: number;
  /** Municipal parking tax, if the city has imposed one. */
  parkingTax: number;
  net: number;
  years: number;
}

export interface GameState {
  version: number;
  seed: number;
  rngState: number;
  year: number;
  turn: number;
  phase: Phase;
  scenario: ScenarioId;
  startYear: number;
  endYear: number;
  rules: Rules;

  /** Relations with the president, CFO, hospital and city. */
  rel: Relations;
  /** 0–100. Spent to get contested proposals approved; earned through trust and kept promises. */
  politicalCapital: number;
  pledges: Pledge[];
  /** Permit price multiplier per category, applied to the base price. */
  permits: Record<GroupId, number>;
  /** Parcels under construction this turn (between submission and the five-year update). */
  sites: number[];
  bridge: CashBridge;

  parcels: Parcel[];
  price: number;
  cash: number;
  /** University population index, 1.0 in 1948. */
  popIndex: number;
  /** Regional transit quality 0–100 (outside the university's direct control). */
  transitQuality: number;
  /** Persistent multiplicative modifier on commuting demand (e.g. hybrid work). */
  demandModifier: number;
  /** Gradual induced-demand stock, in spaces. */
  inducedDemand: number;
  /** Extra capacity from temporary arrangements (events). */
  bonusCapacity: number;

  ind: Indicators;
  commitments: Commitment[];
  debts: Debt[];
  counters: Counters;
  flags: Record<string, boolean>;
  usedEvents: string[];

  /** Latest computed values, so the dashboard can show them between turns. */
  demand: number;
  lastNetRevenue: number;
  lastFinancials: FinancialBreakdown | null;

  /** Actions chosen this turn (ids), applied when the turn is submitted. */
  pendingActions: string[];
  pendingEventId: string | null;
  turnNotes: L[];
  /** Text fragments describing this turn's decisions, for the history log. */
  turnLog: L[];

  history: HistoryEntry[];
  stats: Snapshot[];
  lastReport: TurnReport | null;
}

/** Declarative effect bundle used by policies and events. */
export interface Effects {
  cash?: number;
  faculty?: number;
  students?: number;
  neighborhood?: number;
  sustainability?: number;
  autoDependence?: number;
  inertia?: number;
  transitQuality?: number;
  popIndexMult?: number;
  demandModifierMult?: number;
  bonusCapacity?: number;
  president?: number;
  cfo?: number;
  hospital?: number;
  city?: number;
  politicalCapital?: number;
  priceMult?: number;
  flags?: Record<string, boolean>;
  note?: L;
}

export type PolicyCategory = 'pricing' | 'infrastructure' | 'tdm' | 'administrative';

export interface PolicyTag {
  label: L;
  tone: 'good' | 'bad' | 'neutral';
}

export interface PolicyDef {
  id: string;
  name: L;
  category: PolicyCategory;
  description: L;
  /** Short satirical flavor line. */
  flavor: L;
  minYear: number;
  maxYear?: number;
  tags: PolicyTag[];
  /** Upfront cost given the current state (0 if free). */
  cost: (s: GameState, arg?: string) => number;
  /** Recurring annual cost description, if any. */
  recurring?: (s: GameState, arg?: string) => number;
  /** Returns a reason if unavailable, or null if available. */
  unavailable?: (s: GameState, arg?: string) => L | null;
  /** Mutates a draft state; returns a past-tense history fragment. */
  apply: (s: GameState, arg?: string) => L;
  /** Parcel uses this project can be sited on, in default preference order. */
  sites?: ParcelType[];
  /** True for projects that count against a capital-project ceiling. */
  capital?: boolean;
}

export interface EventChoice {
  label: L;
  detail: L | ((s: GameState) => L);
  /** Mutates a draft state; returns a past-tense history fragment. */
  apply: (s: GameState) => L;
  /** Optional requirement for this choice. Returns reason if unavailable. */
  unavailable?: (s: GameState) => L | null;
}

export interface EventDef {
  id: string;
  title: L;
  eras: EraId[];
  description: (s: GameState) => L;
  condition?: (s: GameState) => boolean;
  /** Relative selection weight (default 1). */
  weight?: number | ((s: GameState) => number);
  choices: EventChoice[];
}

export interface EraDef {
  id: EraId;
  name: L;
  start: number;
  end: number;
  theme: L;
  /** University population growth multiplier per five-year turn. */
  growth: number;
  /** Cultural drift in automobile dependence per turn. */
  autoDrift: number;
  /** Real land/construction cost multiplier. */
  landCost: number;
  president: L;
  /** Drift in regional transit quality per turn. */
  transitDrift: number;
}

export interface Ending {
  id: string;
  title: L;
  summary: L;
  explanation: L;
}
