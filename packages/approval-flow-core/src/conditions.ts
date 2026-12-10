import type { Branch, Condition, DecisionNode } from './types.js';

/** Half-open amount range `[min, max)`; `max: null` means unbounded. Amounts are never negative. */
export interface AmountRange {
  readonly min: number;
  readonly max: number | null;
}

export const AMOUNT_FIELD = 'amount';

/** The amount range a condition selects, or `null` if it is not an amount range condition. */
export function amountRange(condition: Condition | null): AmountRange | null {
  if (!condition || condition.field !== AMOUNT_FIELD) return null;
  switch (condition.op) {
    case 'between':
      return { min: condition.value.min, max: condition.value.max };
    case 'gte':
      return { min: condition.value, max: null };
    case 'lt':
      return { min: 0, max: condition.value };
    case 'eq':
    case 'in':
      return null;
  }
}

/** Builds the narrowest condition expressing a range. */
export function conditionForRange(range: AmountRange): Condition {
  if (range.max === null) return { field: AMOUNT_FIELD, op: 'gte', value: range.min };
  if (range.min === 0) return { field: AMOUNT_FIELD, op: 'lt', value: range.max };
  return { field: AMOUNT_FIELD, op: 'between', value: { min: range.min, max: range.max } };
}

export function isEmptyRange(range: AmountRange): boolean {
  return range.max !== null && range.max <= range.min;
}

export interface RangedBranch {
  readonly id: string;
  readonly range: AmountRange;
}

export interface RangeOverlap {
  readonly a: string;
  readonly b: string;
  readonly range: AmountRange;
}

export interface RangeAnalysis {
  /** Branches whose ranges intersect, with the shared range. */
  readonly overlaps: readonly RangeOverlap[];
  /** Uncovered ranges between 0 and the highest bound, in ascending order. */
  readonly gaps: readonly AmountRange[];
  /** The uncovered range above every bound, or `null` if something covers to infinity. */
  readonly tail: AmountRange | null;
}

const upper = (r: AmountRange): number => r.max ?? Number.POSITIVE_INFINITY;

/** Finds overlaps and gaps in a set of amount ranges covering `[0, ∞)`. */
export function analyzeRanges(items: readonly RangedBranch[]): RangeAnalysis {
  const valid = items.filter((i) => !isEmptyRange(i.range));
  const sorted = [...valid].sort((x, y) => x.range.min - y.range.min || upper(x.range) - upper(y.range));

  const overlaps: RangeOverlap[] = [];
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      const a = sorted[i];
      const b = sorted[j];
      if (!a || !b) continue;
      if (b.range.min >= upper(a.range)) break;
      const max = Math.min(upper(a.range), upper(b.range));
      overlaps.push({
        a: a.id,
        b: b.id,
        range: { min: b.range.min, max: Number.isFinite(max) ? max : null },
      });
    }
  }

  const gaps: AmountRange[] = [];
  let reached = 0;
  for (const { range } of sorted) {
    if (range.min > reached) gaps.push({ min: reached, max: range.min });
    reached = Math.max(reached, upper(range));
  }
  const tail = Number.isFinite(reached) ? { min: reached, max: null } : null;
  return { overlaps, gaps, tail };
}

/** Branches of a decision that test the amount, with their ranges. */
export function rangedBranches(decision: DecisionNode): RangedBranch[] {
  return decision.branches.flatMap((b) => {
    const range = amountRange(b.condition);
    return range ? [{ id: b.id, range }] : [];
  });
}

/**
 * Amount ranges that fall through to the default branch of an amount decision,
 * or `null` when the decision does not split on amount ranges.
 */
export function defaultBranchRanges(decision: DecisionNode): AmountRange[] | null {
  const ranged = rangedBranches(decision);
  if (ranged.length === 0) return null;
  const { gaps, tail } = analyzeRanges(ranged);
  return tail ? [...gaps, tail] : [...gaps];
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

export interface FormatOptions {
  readonly currency?: string;
  readonly locale?: string;
}

export function formatAmount(value: number, { currency = 'EUR', locale = 'en' }: FormatOptions = {}): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: Number.isInteger(value) ? 0 : 2,
  }).format(value);
}

export function formatRange(range: AmountRange, options: FormatOptions = {}): string {
  if (range.max === null) return `≥ ${formatAmount(range.min, options)}`;
  if (range.min === 0) return `< ${formatAmount(range.max, options)}`;
  return `${formatAmount(range.min, options)} – ${formatAmount(range.max, options)}`;
}

const FIELD_LABELS: Record<string, string> = {
  amount: 'Amount',
  department: 'Department',
  priority: 'Priority',
};

export function fieldLabel(field: string): string {
  return FIELD_LABELS[field] ?? field;
}

/** A short human label such as "€0 – €5,000", "Priority = urgent" or "Otherwise". */
export function formatCondition(condition: Condition | null, options: FormatOptions = {}): string {
  if (!condition) return 'Otherwise';
  const range = amountRange(condition);
  if (range) {
    if (condition.op === 'between') {
      return `${formatAmount(range.min, options)} – ${formatAmount(range.max ?? 0, options)}`;
    }
    return formatRange(range, options);
  }
  const field = fieldLabel(condition.field);
  switch (condition.op) {
    case 'between':
      return `${field} ${condition.value.min}–${condition.value.max}`;
    case 'gte':
      return `${field} ≥ ${condition.value}`;
    case 'lt':
      return `${field} < ${condition.value}`;
    case 'eq':
      return `${field} = ${String(condition.value)}`;
    case 'in':
      return `${field} in ${condition.value.join(', ') || '…'}`;
  }
}

/** Chip text for a branch, including what "Otherwise" covers when that can be derived. */
export function describeBranch(branch: Branch, decision: DecisionNode, options: FormatOptions = {}): string {
  if (branch.condition) return formatCondition(branch.condition, options);
  const ranges = defaultBranchRanges(decision);
  if (ranges?.length !== 1 || !ranges[0]) return 'Otherwise';
  return `Otherwise · ${formatRange(ranges[0], options)}`;
}
