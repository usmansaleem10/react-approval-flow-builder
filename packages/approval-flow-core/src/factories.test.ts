import { describe, expect, it } from 'vitest';

import { createEmptyFlow, createLeaveRequestFlow, createPurchaseOrderFlow } from './examples.js';
import {
  DEFAULT_SLA_MINUTES,
  cloneNodeWithNewIds,
  createCustomStep,
  createDecision,
  createFlow,
  createNode,
  createStep,
} from './factories.js';
import { walkNodes } from './tree.js';
import { validate } from './validate.js';

describe('factories', () => {
  it('creates nodes and steps with defaults and unique ids', () => {
    expect(createNode('stage')).toMatchObject({ kind: 'stage', title: 'New stage', steps: [] });
    expect(createNode('end')).toMatchObject({ kind: 'end' });
    expect(createNode('decision')).toMatchObject({ kind: 'decision' });
    expect(createStep('approval')).toMatchObject({
      kind: 'approval',
      slaMinutes: DEFAULT_SLA_MINUTES,
      minApprovals: 1,
    });
    expect(createStep('notification')).toMatchObject({ kind: 'notification', channel: 'email' });
    expect(createStep('task')).toMatchObject({ kind: 'task' });
    expect(createCustomStep('sign', { data: { signer: 'cfo' } })).toMatchObject({
      kind: 'custom',
      type: 'sign',
      caption: 'sign',
    });
    expect(createStep('task').id).not.toBe(createStep('task').id);
    expect(createFlow()).toMatchObject({ name: 'Untitled flow', nodes: [] });
  });

  it('starts every new decision with exactly one default branch', () => {
    const d = createDecision();
    expect(d.branches.filter((b) => b.condition === null)).toHaveLength(1);
  });

  it('clones a subtree with fresh ids everywhere', () => {
    const original = createPurchaseOrderFlow().nodes[1]!;
    const copy = cloneNodeWithNewIds(original);
    const collect = (n: typeof original) => {
      const out: string[] = [];
      for (const { node } of walkNodes([n])) {
        out.push(node.id);
        if (node.kind === 'stage') out.push(...node.steps.map((s) => s.id));
        if (node.kind === 'decision') out.push(...node.branches.map((b) => b.id));
      }
      return out;
    };
    const before = new Set(collect(original));
    expect(collect(copy).some((id) => before.has(id))).toBe(false);
    expect(cloneNodeWithNewIds(createNode('end')).kind).toBe('end');
  });
});

describe('examples', () => {
  it('are valid', () => {
    expect(validate(createPurchaseOrderFlow())).toEqual([]);
    expect(validate(createLeaveRequestFlow())).toEqual([]);
    expect(validate(createEmptyFlow())).toEqual([]);
  });
});
