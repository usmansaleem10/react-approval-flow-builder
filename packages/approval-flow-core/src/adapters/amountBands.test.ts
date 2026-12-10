import { describe, expect, it } from 'vitest';

import { createLeaveRequestFlow, createPurchaseOrderFlow } from '../examples.js';
import { approval, between, branch, decision, end, flowOf, notify, stage, task } from '../test/fixtures.js';
import type { Flow } from '../types.js';
import { validate } from '../validate.js';
import { type AmountBandPolicy, fromAmountBands, toAmountBands, toMoney } from './amountBands.js';

const manager = approval('m', { caption: 'Manager', approver: { kind: 'reporting_line', refs: ['direct_manager'] } });
const finance = approval('f', {
  caption: 'Finance',
  approver: { kind: 'department_role', refs: ['finance:controller'] },
  editableFields: ['gl_account'],
  slaMinutes: 1440,
});
const cfo = approval('c', { caption: 'CFO', approver: { kind: 'role', refs: ['cfo'] }, allowIncrease: true });

const bandsOf = (flow: Flow): AmountBandPolicy => {
  const result = toAmountBands(flow);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
};

describe('toAmountBands', () => {
  it('exports the purchase order example as three bands', () => {
    const result = toAmountBands(createPurchaseOrderFlow());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { bands } = result.value;
    expect(bands.map((b) => [b.amountMin, b.amountMax, b.steps.map((s) => s.caption)])).toEqual([
      ['0.00', '5000.00', ['Line manager approval']],
      ['5000.00', '20000.00', ['Line manager approval', 'Finance review']],
      ['20000.00', null, ['Line manager approval', 'Finance review', 'CFO approval']],
    ]);
    expect(bands.every((b) => !b.autoApprove)).toBe(true);
    expect(result.skipped.map((s) => `${s.kind}:${s.caption}`)).toEqual([
      'task:Reserve budget',
      'notification:Notify requester',
      'notification:Notify procurement',
      'notification:Send PO to supplier',
    ]);
  });

  it('maps every approval field', () => {
    const { bands } = bandsOf(flowOf(stage('S', [finance])));
    expect(bands).toEqual([
      {
        amountMin: '0.00',
        amountMax: null,
        autoApprove: false,
        steps: [
          {
            approverKind: 'department_role',
            approverRefs: ['finance:controller'],
            minApprovals: 1,
            caption: 'Finance',
            editableFields: ['gl_account'],
            allowIncrease: false,
            slaMinutes: 1440,
          },
        ],
      },
    ]);
  });

  it('treats a branch that ends without approvals as auto-approve', () => {
    const flow = flowOf(
      decision('D', [
        branch('tiny', { field: 'amount', op: 'lt', value: 500 }, [end('E')]),
        branch('rest', null, [stage('S', [manager])]),
      ]),
    );
    const { bands } = bandsOf(flow);
    expect(bands[0]).toEqual({ amountMin: '0.00', amountMax: '500.00', autoApprove: true, steps: [] });
    expect(bands[1]).toMatchObject({ amountMin: '500.00', amountMax: null, autoApprove: false });
  });

  it('prepends stages before the decision and appends stages after it unless a branch ends', () => {
    const flow = flowOf(
      stage('pre', [manager]),
      decision('D', [
        branch('low', between(0, 1000), [end('E')]),
        branch('high', null, [stage('S', [finance])]),
      ]),
      stage('post', [cfo]),
    );
    const { bands } = bandsOf(flow);
    expect(bands.map((b) => b.steps.map((s) => s.caption))).toEqual([['Manager'], ['Manager', 'Finance', 'CFO']]);
  });

  it('splits the default branch into one band per uncovered range', () => {
    const flow = flowOf(
      decision('D', [
        branch('mid', between(1000, 2000), [stage('S', [finance])]),
        branch('rest', null, [stage('T', [manager])]),
      ]),
    );
    expect(bandsOf(flow).bands.map((b) => `${b.amountMin}-${String(b.amountMax)}:${b.steps[0]?.caption ?? ''}`)).toEqual([
      '0.00-1000.00:Manager',
      '1000.00-2000.00:Finance',
      '2000.00-null:Manager',
    ]);
  });

  it('drops a default branch that covers nothing', () => {
    const flow = flowOf(
      decision('D', [
        branch('low', between(0, 1000), [stage('S', [manager])]),
        branch('high', { field: 'amount', op: 'gte', value: 1000 }, [stage('T', [finance])]),
        branch('never', null, [stage('U', [cfo])]),
      ]),
    );
    expect(bandsOf(flow).bands).toHaveLength(2);
  });

  it('exports a flow without a decision as one band', () => {
    const { bands } = bandsOf(createLeaveRequestFlow());
    expect(bands).toHaveLength(1);
    expect(bands[0]).toMatchObject({ amountMin: '0.00', amountMax: null });
    expect(bandsOf(flowOf()).bands).toEqual([{ amountMin: '0.00', amountMax: null, autoApprove: true, steps: [] }]);
  });

  describe('typed errors for flows bands cannot express', () => {
    it('MULTIPLE_DECISIONS', () => {
      const d = () => decision(crypto.randomUUID(), [branch('a', between(0, 1), [stage('S')]), branch('b', null)]);
      expect(toAmountBands(flowOf(d(), d()))).toMatchObject({ ok: false, error: { code: 'MULTIPLE_DECISIONS' } });
    });
    it('NOT_AN_AMOUNT_DECISION', () => {
      const flow = flowOf(decision('D', [branch('a', { field: 'priority', op: 'eq', value: 'high' }), branch('b', null)]));
      expect(toAmountBands(flow)).toMatchObject({ ok: false, error: { code: 'NOT_AN_AMOUNT_DECISION', nodeId: 'D' } });
    });
    it('NESTED_DECISION in a conditional or default branch', () => {
      const inner = decision('inner', [branch('x', between(0, 1)), branch('y', null)]);
      const a = flowOf(decision('D', [branch('a', between(0, 5), [inner]), branch('b', null)]));
      const b = flowOf(decision('D', [branch('a', between(0, 5)), branch('b', null, [inner])]));
      expect(toAmountBands(a)).toMatchObject({ ok: false, error: { code: 'NESTED_DECISION', nodeId: 'inner' } });
      expect(toAmountBands(b)).toMatchObject({ ok: false, error: { code: 'NESTED_DECISION', nodeId: 'inner' } });
    });
    it('DEFAULT_BRANCH_COUNT', () => {
      const flow = flowOf(decision('D', [branch('a', between(0, 5)), branch('b', between(5, 9))]));
      expect(toAmountBands(flow)).toMatchObject({ ok: false, error: { code: 'DEFAULT_BRANCH_COUNT' } });
    });
    it('INVALID_RANGE', () => {
      const flow = flowOf(decision('D', [branch('a', between(5, 5)), branch('b', null)]));
      expect(toAmountBands(flow)).toMatchObject({ ok: false, error: { code: 'INVALID_RANGE' } });
    });
    it('OVERLAPPING_RANGES', () => {
      const flow = flowOf(decision('D', [branch('a', between(0, 10)), branch('b', between(5, 20)), branch('c', null)]));
      expect(toAmountBands(flow)).toMatchObject({ ok: false, error: { code: 'OVERLAPPING_RANGES', nodeId: 'D' } });
    });
  });

  it('formats money with two decimals', () => {
    expect(toMoney(0)).toBe('0.00');
    expect(toMoney(1234.5)).toBe('1234.50');
    expect(toMoney(0.1 + 0.2)).toBe('0.30');
  });
});

describe('fromAmountBands', () => {
  const policy: AmountBandPolicy = {
    bands: [
      { amountMin: '0.00', amountMax: '500.00', autoApprove: true, steps: [] },
      {
        amountMin: '500.00',
        amountMax: '5000.00',
        autoApprove: false,
        steps: [
          {
            approverKind: 'reporting_line',
            approverRefs: ['direct_manager'],
            minApprovals: 1,
            caption: 'Manager',
            editableFields: [],
            allowIncrease: false,
            slaMinutes: 240,
          },
        ],
      },
      {
        amountMin: '5000.00',
        amountMax: null,
        autoApprove: false,
        steps: [
          {
            approverKind: 'user_list',
            approverRefs: ['u1', 'u2', 'u3'],
            minApprovals: 2,
            caption: 'Board',
            editableFields: ['amount'],
            allowIncrease: true,
            slaMinutes: 2880,
          },
        ],
      },
    ],
  };

  it('builds a valid flow with one amount decision', () => {
    const result = fromAmountBands(policy, { name: 'Imported', documentType: 'po', currency: 'USD', locale: 'en-US' });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(validate(result.flow)).toEqual([]);
    expect(result.flow).toMatchObject({ name: 'Imported', documentType: 'po' });
    const [d] = result.flow.nodes;
    expect(d?.kind).toBe('decision');
    if (d?.kind !== 'decision') return;
    expect(d.branches.map((b) => b.label)).toEqual(['< $500', '$500 – $5,000', '≥ $5,000']);
    expect(d.branches[2]?.condition).toBeNull();
    expect(d.branches[0]?.sequence.map((n) => n.kind)).toEqual(['end']);
  });

  it('round-trips bands → flow → bands', () => {
    const result = fromAmountBands(policy);
    expect(result.ok && toAmountBands(result.flow)).toMatchObject({ ok: true, value: policy, skipped: [] });
  });

  it('round-trips flow → bands → flow → bands for the purchase order example', () => {
    const first = bandsOf(createPurchaseOrderFlow());
    const rebuilt = fromAmountBands(first);
    expect(rebuilt.ok).toBe(true);
    if (rebuilt.ok) expect(bandsOf(rebuilt.flow)).toEqual(first);
  });

  it('accepts unsorted bands and single-band policies', () => {
    const reversed = fromAmountBands({ bands: [...policy.bands].reverse() });
    expect(reversed.ok && bandsOf(reversed.flow)).toEqual(policy);
    const single = fromAmountBands({ bands: [{ amountMin: '0', amountMax: null, autoApprove: true, steps: [] }] });
    expect(single.ok && single.flow.nodes.map((n) => n.kind)).toEqual(['end']);
  });

  it.each([
    ['non-decimal amount', [{ amountMin: 'abc', amountMax: null, autoApprove: true, steps: [] }]],
    ['bad upper amount', [{ amountMin: '0', amountMax: '1e5', autoApprove: true, steps: [] }]],
    ['autoApprove with steps', [{ amountMin: '0', amountMax: null, autoApprove: true, steps: policy.bands[1]!.steps }]],
    ['no steps without autoApprove', [{ amountMin: '0', amountMax: null, autoApprove: false, steps: [] }]],
    ['empty band', [{ amountMin: '5', amountMax: '5', autoApprove: true, steps: [] }]],
    ['gap', [policy.bands[0]!, policy.bands[2]!]],
    ['not from zero', [policy.bands[2]!]],
    ['overlap', [policy.bands[0]!, { ...policy.bands[1]!, amountMin: '400.00' }, policy.bands[2]!]],
    ['two open ends', [policy.bands[0]!, { ...policy.bands[1]!, amountMin: '500.00', amountMax: null }, policy.bands[2]!]],
    ['bounded top', [policy.bands[0]!, policy.bands[1]!]],
    ['empty policy', []],
  ])('rejects %s with INVALID_BANDS', (_name, bands) => {
    expect(fromAmountBands({ bands })).toMatchObject({ ok: false, error: { code: 'INVALID_BANDS' } });
  });

  it('skips notification and task steps but keeps their order in the report', () => {
    const flow = flowOf(stage('S', [task('t'), manager, notify('n')]));
    const result = toAmountBands(flow);
    expect(result.ok && result.skipped.map((s) => s.stepId)).toEqual(['t', 'n']);
  });
});
