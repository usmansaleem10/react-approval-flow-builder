import { describe, expect, it } from 'vitest';

import {
  amountRange,
  analyzeRanges,
  conditionForRange,
  defaultBranchRanges,
  describeBranch,
  fieldLabel,
  formatAmount,
  formatCondition,
  formatRange,
  isEmptyRange,
  rangedBranches,
} from './conditions.js';
import { between, branch, decision } from './test/fixtures.js';

describe('amountRange', () => {
  it('maps amount conditions to half-open ranges', () => {
    expect(amountRange(between(10, 20))).toEqual({ min: 10, max: 20 });
    expect(amountRange({ field: 'amount', op: 'gte', value: 5 })).toEqual({ min: 5, max: null });
    expect(amountRange({ field: 'amount', op: 'lt', value: 5 })).toEqual({ min: 0, max: 5 });
  });
  it('ignores non-amount and non-range conditions', () => {
    expect(amountRange(null)).toBeNull();
    expect(amountRange({ field: 'priority', op: 'gte', value: 1 })).toBeNull();
    expect(amountRange({ field: 'amount', op: 'eq', value: 1 })).toBeNull();
    expect(amountRange({ field: 'amount', op: 'in', value: ['1'] })).toBeNull();
  });
  it('round-trips through conditionForRange', () => {
    for (const range of [
      { min: 0, max: 5 },
      { min: 5, max: null },
      { min: 5, max: 9 },
    ]) {
      expect(amountRange(conditionForRange(range))).toEqual(range);
    }
  });
  it('detects empty ranges', () => {
    expect(isEmptyRange({ min: 5, max: 5 })).toBe(true);
    expect(isEmptyRange({ min: 5, max: null })).toBe(false);
  });
});

describe('analyzeRanges', () => {
  const r = (id: string, min: number, max: number | null) => ({ id, range: { min, max } });

  it('accepts a contiguous tiling', () => {
    expect(analyzeRanges([r('a', 0, 5), r('b', 5, 20), r('c', 20, null)])).toEqual({
      overlaps: [],
      gaps: [],
      tail: null,
    });
  });
  it('reports the open tail', () => {
    expect(analyzeRanges([r('a', 0, 5), r('b', 5, 20)]).tail).toEqual({ min: 20, max: null });
  });
  it('reports gaps including one from zero', () => {
    const { gaps } = analyzeRanges([r('a', 100, 200), r('b', 300, 400)]);
    expect(gaps).toEqual([
      { min: 0, max: 100 },
      { min: 200, max: 300 },
    ]);
  });
  it('reports overlaps pairwise', () => {
    const { overlaps } = analyzeRanges([r('a', 0, 10), r('b', 5, 20), r('c', 8, null)]);
    expect(overlaps).toEqual([
      { a: 'a', b: 'b', range: { min: 5, max: 10 } },
      { a: 'a', b: 'c', range: { min: 8, max: 10 } },
      { a: 'b', b: 'c', range: { min: 8, max: 20 } },
    ]);
  });
  it('handles two open-ended ranges', () => {
    expect(analyzeRanges([r('a', 0, null), r('b', 10, null)]).overlaps).toEqual([
      { a: 'a', b: 'b', range: { min: 10, max: null } },
    ]);
  });
  it('ignores empty ranges', () => {
    expect(analyzeRanges([r('a', 5, 5)])).toEqual({ overlaps: [], gaps: [], tail: { min: 0, max: null } });
  });
});

describe('default branch coverage', () => {
  it('derives what "Otherwise" covers', () => {
    const d = decision('D', [branch('a', between(0, 5000)), branch('b', null)]);
    expect(rangedBranches(d)).toEqual([{ id: 'a', range: { min: 0, max: 5000 } }]);
    expect(defaultBranchRanges(d)).toEqual([{ min: 5000, max: null }]);
    expect(describeBranch(d.branches[1]!, d)).toBe('Otherwise · ≥ €5,000');
    expect(describeBranch(d.branches[0]!, d)).toBe('€0 – €5,000');
  });
  it('falls back to plain "Otherwise" when coverage is not a single range', () => {
    const d = decision('D', [branch('a', between(100, 200)), branch('b', null)]);
    expect(describeBranch(d.branches[1]!, d)).toBe('Otherwise');
    const nonAmount = decision('D', [branch('a', { field: 'priority', op: 'eq', value: 'high' }), branch('b', null)]);
    expect(defaultBranchRanges(nonAmount)).toBeNull();
    expect(describeBranch(nonAmount.branches[1]!, nonAmount)).toBe('Otherwise');
  });
});

describe('formatting', () => {
  it('formats amounts and ranges with currency and locale', () => {
    expect(formatAmount(5000)).toBe('€5,000');
    expect(formatAmount(12.5)).toBe('€12.50');
    expect(formatAmount(5000, { currency: 'USD', locale: 'en-US' })).toBe('$5,000');
    expect(formatRange({ min: 0, max: 5000 })).toBe('< €5,000');
    expect(formatRange({ min: 20000, max: null })).toBe('≥ €20,000');
    expect(formatRange({ min: 5000, max: 20000 })).toBe('€5,000 – €20,000');
  });
  it('formats every condition kind', () => {
    expect(formatCondition(null)).toBe('Otherwise');
    expect(formatCondition(between(0, 5000))).toBe('€0 – €5,000');
    expect(formatCondition({ field: 'amount', op: 'gte', value: 1 })).toBe('≥ €1');
    expect(formatCondition({ field: 'priority', op: 'between', value: { min: 1, max: 3 } })).toBe('Priority 1–3');
    expect(formatCondition({ field: 'priority', op: 'gte', value: 2 })).toBe('Priority ≥ 2');
    expect(formatCondition({ field: 'priority', op: 'lt', value: 2 })).toBe('Priority < 2');
    expect(formatCondition({ field: 'priority', op: 'eq', value: 'urgent' })).toBe('Priority = urgent');
    expect(formatCondition({ field: 'department', op: 'in', value: ['IT', 'HR'] })).toBe('Department in IT, HR');
    expect(formatCondition({ field: 'department', op: 'in', value: [] })).toBe('Department in …');
    expect(fieldLabel('cost_center')).toBe('cost_center');
  });
});
