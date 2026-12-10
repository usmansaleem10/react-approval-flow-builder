import { describe, expect, it } from 'vitest';

import { createLeaveRequestFlow, createPurchaseOrderFlow } from './examples.js';
import { approval, between, branch, decision, end, flowOf, notify, sampleFlow, stage, task } from './test/fixtures.js';
import type { CustomStep } from './types.js';
import { hasErrors, issuesByNode, validate } from './validate.js';

const codes = (flow: Parameters<typeof validate>[0], options?: Parameters<typeof validate>[1]) =>
  validate(flow, options).map((i) => i.code);

describe('validate', () => {
  it('accepts the sample and example flows', () => {
    expect(validate(sampleFlow())).toEqual([]);
    expect(validate(createPurchaseOrderFlow())).toEqual([]);
    expect(validate(createLeaveRequestFlow())).toEqual([]);
  });

  it('flags flow-level problems', () => {
    expect(codes({ ...flowOf(stage('S')), name: ' ' })).toEqual(['FLOW_NAME_REQUIRED']);
    expect(codes(flowOf(stage('S', [notify('n')])))).toEqual(['FLOW_HAS_NO_APPROVALS']);
    expect(codes(flowOf())).toEqual([]);
  });

  it('requires at least two branches and exactly one default per decision', () => {
    expect(codes(flowOf(decision('D', [branch('a', null, [stage('S')])])))).toContain('DECISION_TOO_FEW_BRANCHES');
    expect(
      codes(flowOf(decision('D', [branch('a', between(0, 5), [stage('S')]), branch('b', between(5, 9))]))),
    ).toContain('DECISION_NO_DEFAULT');
    expect(codes(flowOf(decision('D', [branch('a', null, [stage('S')]), branch('b', null)])))).toContain(
      'DECISION_MULTIPLE_DEFAULTS',
    );
  });

  it('checks approval steps', () => {
    const flow = flowOf(
      stage('S', [
        approval('noRefs', { approver: { kind: 'role', refs: [] } }),
        approval('tooMany', { approver: { kind: 'user_list', refs: ['u1', 'u2'] }, minApprovals: 3 }),
        approval('zero', { minApprovals: 0 }),
        approval('noSla', { slaMinutes: 0 }),
        approval('ok', { approver: { kind: 'user_list', refs: ['u1', 'u2'] }, minApprovals: 2 }),
        approval('', { caption: '' }),
      ]),
    );
    const issues = validate(flow);
    expect(issues.map((i) => `${i.targetId}:${i.code}`)).toEqual([
      'noRefs:APPROVER_REFS_REQUIRED',
      'tooMany:MIN_APPROVALS_EXCEEDS_USERS',
      'zero:MIN_APPROVALS_INVALID',
      'noSla:SLA_REQUIRED',
      ':STEP_CAPTION_REQUIRED',
    ]);
    expect(issues[1]?.message).toBe('"tooMany" requires 3 approvals but lists only 2 users.');
    expect(issues.every((i) => i.nodeId === 'S' && i.targetKind === 'step')).toBe(true);
  });

  it('uses singular wording for one user', () => {
    const flow = flowOf(
      stage('S', [approval('a', { approver: { kind: 'user_list', refs: ['u1'] }, minApprovals: 2 })]),
    );
    expect(validate(flow)[0]?.message).toMatch(/only 1 user\.$/);
  });

  it('checks notification and task steps', () => {
    const flow = flowOf(stage('S', [approval('a'), notify('n', { to: [] }), task('t', { action: ' ' })]));
    expect(codes(flow)).toEqual(['NOTIFICATION_RECIPIENTS_REQUIRED', 'TASK_ACTION_REQUIRED']);
  });

  it('runs host validators for custom steps', () => {
    const custom: CustomStep = { kind: 'custom', id: 'c', caption: 'Sign', type: 'sign', data: {} };
    const flow = flowOf(stage('S', [approval('a'), custom]));
    expect(codes(flow)).toEqual([]);
    const issues = validate(flow, { customSteps: { sign: () => ['Pick a signer.'] } });
    expect(issues).toMatchObject([{ code: 'CUSTOM_STEP_INVALID', targetId: 'c', message: 'Pick a signer.' }]);
  });

  it('flags empty stages and missing titles', () => {
    expect(codes(flowOf(stage('S', [], ''), stage('T')))).toEqual(['STAGE_TITLE_REQUIRED', 'STAGE_EMPTY']);
  });

  it('flags End nodes that are not last, and unreachable nodes after a fully ending decision', () => {
    expect(codes(flowOf(end('E'), stage('S')))).toEqual(['END_NOT_LAST']);
    const allEnd = flowOf(
      decision('D', [branch('a', between(0, 5), [end('E1')]), branch('b', null, [stage('S'), end('E2')])]),
      stage('After'),
    );
    expect(codes(allEnd)).toEqual(['UNREACHABLE_AFTER_DECISION']);
    const nestedEnd = flowOf(
      decision('D', [branch('a', between(0, 5), [end('E1'), stage('X')]), branch('b', null, [stage('S')])]),
    );
    expect(codes(nestedEnd)).toEqual(['END_NOT_LAST']);
  });

  it('reports overlapping and gapped amount ranges', () => {
    const flow = flowOf(
      decision('D', [
        branch('low', between(100, 5000), [stage('S1')]),
        branch('mid', between(4000, 10000), [stage('S2')]),
        branch('high', { field: 'amount', op: 'gte', value: 12000 }, [stage('S3')]),
        branch('rest', null, [stage('S4')]),
      ]),
    );
    const issues = validate(flow);
    expect(issues.map((i) => `${i.code}:${i.severity}`)).toEqual([
      'AMOUNT_RANGES_OVERLAP:error',
      'AMOUNT_RANGES_GAP:warning',
      'AMOUNT_RANGES_GAP:warning',
    ]);
    expect(issues[0]).toMatchObject({ targetId: 'mid', nodeId: 'D' });
    expect(issues[0]?.message).toBe('"low" and "mid" overlap at €4,000 – €5,000.');
    expect(issues[1]?.message).toContain('< €100');
    expect(issues[2]?.message).toContain('€10,000 – €12,000');
  });

  it('honours the currency format in messages', () => {
    const flow = flowOf(decision('D', [branch('a', between(10, 20), [stage('S')]), branch('b', null, [stage('T')])]));
    expect(validate(flow, { format: { currency: 'USD', locale: 'en-US' } })[0]?.message).toContain('< $10');
  });

  it('checks individual branch conditions and labels', () => {
    const flow = flowOf(
      decision('D', [
        { ...branch('a', between(10, 10), [stage('S')]), label: '' },
        branch('b', { field: 'department', op: 'in', value: [] }, [stage('T')]),
        branch('c', null, [stage('U')]),
      ]),
    );
    expect(codes(flow)).toEqual(['BRANCH_LABEL_REQUIRED', 'CONDITION_EMPTY_RANGE', 'CONDITION_EMPTY_LIST']);
  });

  it('detects duplicate ids', () => {
    const flow = flowOf(stage('S', [approval('x')]), stage('S', [approval('x')]));
    expect(codes(flow)).toEqual(['DUPLICATE_ID', 'DUPLICATE_ID']);
  });

  it('gives each issue a unique key', () => {
    const issues = validate(flowOf(stage('S', []), stage('T', [])));
    expect(new Set(issues.map((i) => i.key)).size).toBe(issues.length);
  });
});

describe('issue helpers', () => {
  it('groups issues by target and node', () => {
    const issues = validate(flowOf(stage('S', [approval('a', { slaMinutes: 0 })])));
    const map = issuesByNode(issues);
    expect(map.get('a')).toHaveLength(1);
    expect(map.get('S')).toHaveLength(1);
    expect(hasErrors(issues)).toBe(true);
    expect(hasErrors([])).toBe(false);
  });
});
