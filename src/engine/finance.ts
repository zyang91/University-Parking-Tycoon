/** Operating statement, bond arithmetic and asset values. Constant game dollars throughout. */
import { BOND_RATE, eraFor, TURN_YEARS } from './eras';
import { commitmentAnnualCost } from './policies';
import { C, capacity, countParcels, hasCommitment, landCost } from './state';
import { averagePayment, medicalNeed } from './travel';
import type { Debt, FinancialBreakdown, GameState } from './types';

export const BOND_YEARS = 20;
export const BOND_TURNS = BOND_YEARS / TURN_YEARS;
export const CITY_PARKING_TAX = 0.12;
const HOUSING_NET_RENT = 32_000;
const MEDICAL_TRANSFER = 25_000;

/** Level annual payment that retires `principal` over `years` at `rate`. */
export function annuity(principal: number, rate: number, years = BOND_YEARS): number {
  return rate === 0 ? principal / years : (principal * rate) / (1 - Math.pow(1 + rate, -years));
}

export interface Financing {
  total: number;
  upfront: number;
  principal: number;
  rate: number;
  annual: number;
}

/** Split a project between reserves and a 20-year bond at the era's rate. */
export function finance(s: GameState, baseTotal: number, upfrontShare: number): Financing {
  const era = eraFor(s.year);
  const total = Math.round(baseTotal * landCost(s) ** 0.6);
  const upfront = Math.round(total * upfrontShare);
  const principal = total - upfront;
  const rate = BOND_RATE[era.id];
  return { total, upfront, principal, rate, annual: Math.round(annuity(principal, rate)) };
}

/** Principal still owed: the present value of the remaining payments. */
export function outstanding(d: Debt): number {
  const n = d.turnsRemaining * TURN_YEARS;
  const r = d.rate ?? 0.05;
  return Math.round((d.annualPayment * (1 - Math.pow(1 + r, -n))) / r);
}
export const totalDebt = (s: GameState) => s.debts.reduce((sum, d) => sum + outstanding(d), 0);

/** Straight-line depreciation over 40 years for garages and 20 for surface lots (non-cash). */
export function annualDepreciation(s: GameState): number {
  const scale = landCost(s) ** 0.6;
  return Math.round((countParcels(s, 'garage') * 800_000 * scale) / 40 + (countParcels(s, 'lot') * 120_000) / 20);
}

export function annualFinancials(s: GameState, demand: number, years: number): FinancialBreakdown {
  const r = Math.round;
  const cap = capacity(s);
  const occupied = Math.min(cap, demand);
  const compliance = hasCommitment(s, 'enforcement') ? 1.0 : 0.88;
  const diff = hasCommitment(s, 'differentiatedPricing') ? 1.08 : 1;
  const permitRevenue = r(occupied * averagePayment(s) * compliance * diff);
  // Vacant beds and idle clinics pay nothing: only medical floors that are needed bring a transfer.
  const extraMedical = Math.max(0, Math.min(countParcels(s, 'hospital'), medicalNeed(s)) - 1);
  const otherIncome = r(countParcels(s, 'housing') * HOUSING_NET_RENT + extraMedical * MEDICAL_TRANSFER);
  const operatingCost = r(cap * C.OPEX_PER_SPACE);
  let maintenanceCost = 0;
  for (const p of s.parcels) {
    if (p.type === 'lot') maintenanceCost += C.LOT_MAINTENANCE;
    if (p.type === 'garage') maintenanceCost += C.GARAGE_MAINTENANCE * (p.condition < 40 ? 2 : 1);
  }
  const programCost = r(s.commitments.reduce((sum, c) => sum + commitmentAnnualCost(s, c.id), 0));
  const debtService = r(s.debts.reduce((sum, d) => sum + (d.turnsRemaining > 0 ? d.annualPayment : 0), 0));
  const interest = r(s.cash < 0 ? -s.cash * C.INTEREST_RATE : 0);
  const parkingTax = r(s.flags.parkingTax ? permitRevenue * CITY_PARKING_TAX : 0);
  // Net is computed from the rounded lines so the printed statement always adds up.
  const net =
    permitRevenue + otherIncome - operatingCost - maintenanceCost - programCost - debtService - interest - parkingTax;
  return { permitRevenue, otherIncome, operatingCost, maintenanceCost, programCost, debtService, interest, parkingTax, net, years };
}
