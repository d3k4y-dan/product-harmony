import type { RoleCode } from '../master-data/role.entity';
import type { ResignationStatus } from './resignation.entity';

/** Roles allowed to review resignations at all. */
export const REVIEW_ROLES: RoleCode[] = ['supervisor', 'manager', 'admin'];

/**
 * Where a new resignation lands. The chain is supervisor → manager → admin, so
 * an applicant only enters the chain below their own level.
 */
export function routeStatus(applicantRole: RoleCode | null | undefined): ResignationStatus {
  if (applicantRole === 'admin') return 'approved';
  if (applicantRole === 'manager') return 'pending_admin';
  if (applicantRole === 'supervisor') return 'pending_manager';
  return 'pending_supervisor';
}

export type DecisionStep = 'supervisor' | 'manager' | 'admin';

export type DecisionCheck =
  | { ok: true; step: DecisionStep; next: ResignationStatus }
  | { ok: false; kind: 'forbidden' | 'closed'; reason: string };

/**
 * Who may act on the current step, and what the request becomes on approval.
 * A higher role may act on a lower step and the request still walks the rest of
 * the chain, except an admin whose approval is always final.
 */
export function canDecide(
  status: ResignationStatus,
  actorRole: RoleCode | null | undefined,
  isOwnRequest = false,
): DecisionCheck {
  const role = actorRole ?? 'employee';
  if (isOwnRequest)
    return { ok: false, kind: 'forbidden', reason: 'You cannot decide your own resignation' };
  if (!REVIEW_ROLES.includes(role))
    return {
      ok: false,
      kind: 'forbidden',
      reason: 'Only a supervisor, manager or admin can review resignations',
    };

  if (status === 'pending_supervisor') {
    if (role === 'admin') return { ok: true, step: 'admin', next: 'approved' };
    if (role === 'manager') return { ok: true, step: 'manager', next: 'pending_admin' };
    return { ok: true, step: 'supervisor', next: 'pending_manager' };
  }
  if (status === 'pending_manager') {
    if (role === 'admin') return { ok: true, step: 'admin', next: 'approved' };
    if (role === 'manager') return { ok: true, step: 'manager', next: 'pending_admin' };
    return {
      ok: false,
      kind: 'forbidden',
      reason: 'This resignation is awaiting the manager',
    };
  }
  if (status === 'pending_admin') {
    return role === 'admin'
      ? { ok: true, step: 'admin', next: 'approved' }
      : { ok: false, kind: 'forbidden', reason: 'This resignation is awaiting an admin' };
  }
  return { ok: false, kind: 'closed', reason: `A ${status} resignation can no longer be reviewed` };
}

export interface BenefitBreakdown {
  basic_salary: number;
  /** Whole months of service, counted from the joining month. */
  service_months: number;
  /** Months expressed in years (May → next May = 1.00). */
  service_years: number;
  /** 50% of one basic salary for every completed year, pro-rated per month. */
  benefit_amount: number;
}

/**
 * End-of-service benefit: 50% of the current basic salary per year of service.
 * A year runs from the joining month, so joining in May completes one year the
 * following May. Part years are pro-rated by completed months.
 */
export function calculateBenefit(
  joinDate: string,
  lastWorkingDate: string,
  basicSalary: number,
): BenefitBreakdown {
  const [jy, jm, jd] = joinDate.slice(0, 10).split('-').map(Number);
  const [ly, lm, ld] = lastWorkingDate.slice(0, 10).split('-').map(Number);
  let months = (ly - jy) * 12 + (lm - jm);
  // The month only counts once the joining day-of-month has come round again.
  if (ld < jd) months -= 1;
  if (!Number.isFinite(months) || months < 0) months = 0;
  const years = months / 12;
  const salary = Number.isFinite(basicSalary) ? basicSalary : 0;
  const amount = Math.round(salary * 0.5 * years * 100) / 100;
  return {
    basic_salary: salary,
    service_months: months,
    service_years: Math.round(years * 100) / 100,
    benefit_amount: amount,
  };
}

/* ------------------------------------------------------- contract window */

/** Months before the contract ends during which a resignation may be filed. */
export const RESIGNATION_WINDOW_MONTHS = 3;

export interface ContractEligibility {
  has_contract_end: boolean;
  contract_end_date: string | null;
  /** First day the employee may file a resignation. */
  window_opens_on: string | null;
  /** Earliest allowed resignation / last working date. */
  earliest_resignation_date: string | null;
  eligible: boolean;
  reason: string | null;
}

/** Shift an ISO date back by a number of whole months. */
function minusMonths(iso: string, months: number): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  const base = new Date(Date.UTC(y, (m - 1) - months, 1));
  const lastDay = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate();
  base.setUTCDate(Math.min(d, lastDay));
  return base.toISOString().slice(0, 10);
}

/**
 * Employees on a fixed-term contract may only resign inside the last
 * {@link RESIGNATION_WINDOW_MONTHS} months of that contract, and the
 * resignation can never take effect before the contract expires.
 */
export function contractEligibility(
  contractEnd: string | null | undefined,
  today: string = new Date().toISOString().slice(0, 10),
): ContractEligibility {
  if (!contractEnd)
    return {
      has_contract_end: false,
      contract_end_date: null,
      window_opens_on: null,
      earliest_resignation_date: null,
      eligible: true,
      reason: null,
    };

  const end = contractEnd.slice(0, 10);
  const opens = minusMonths(end, RESIGNATION_WINDOW_MONTHS);
  const eligible = today >= opens;
  return {
    has_contract_end: true,
    contract_end_date: end,
    window_opens_on: opens,
    earliest_resignation_date: end,
    eligible,
    reason: eligible
      ? null
      : `Your contract runs until ${end}. A resignation can only be filed from ${opens}, the last ${RESIGNATION_WINDOW_MONTHS} months of the contract.`,
  };
}
