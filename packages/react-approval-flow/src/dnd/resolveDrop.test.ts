import type { Flow } from '@usmansaleem10/approval-flow-core';
import { describe, expect, it } from 'vitest';

import { testFlow } from '../test/fixtures.js';
import { type DropData, isCompatible, isInsideDragged, resolveDrop } from './resolveDrop.js';

const slot = (path: number[], withinIds: string[] = []): DropData => ({ type: 'node-slot', path, withinIds });
const stage = (stageId: string, withinIds: string[] = []): DropData => ({ type: 'stage', stageId, withinIds });
const stepOver = (id: string, stageId: string): DropData => ({ type: 'step', id, stageId, withinIds: [] });
const branchOver = (id: string, decisionId = 'amount'): DropData => ({ type: 'branch', id, decisionId, withinIds: [] });

const twoStepFlow = (): Flow => {
  const flow = testFlow();
  return {
    ...flow,
    nodes: [
      {
        kind: 'stage',
        id: 'intake',
        title: 'Intake',
        steps: [
          { kind: 'task', id: 'a', caption: 'a', action: 'x' },
          { kind: 'task', id: 'b', caption: 'b', action: 'x' },
          { kind: 'task', id: 'c', caption: 'c', action: 'x' },
        ],
      },
      ...flow.nodes.slice(1),
      { kind: 'end', id: 'E' },
    ],
  };
};

describe('compatibility', () => {
  it('pairs drag types with drop types', () => {
    expect(isCompatible({ type: 'palette-step', stepKey: 'approval' }, stage('x'))).toBe(true);
    expect(isCompatible({ type: 'step', id: 'a' }, stepOver('b', 'x'))).toBe(true);
    expect(isCompatible({ type: 'step', id: 'a' }, slot([0]))).toBe(false);
    expect(isCompatible({ type: 'node', id: 'a' }, slot([0]))).toBe(true);
    expect(isCompatible({ type: 'palette-node', kind: 'stage' }, stage('x'))).toBe(false);
    expect(isCompatible({ type: 'branch', id: 'a' }, branchOver('b'))).toBe(true);
    expect(isCompatible({ type: 'branch', id: 'a' }, slot([0]))).toBe(false);
  });

  it('ignores targets inside the dragged node', () => {
    expect(isInsideDragged({ type: 'node', id: 'amount' }, slot([1, 0, 0], ['amount']))).toBe(true);
    expect(isInsideDragged({ type: 'node', id: 'intake' }, stage('intake'))).toBe(true);
    expect(isInsideDragged({ type: 'node', id: 'intake' }, stepOver('a', 'intake'))).toBe(true);
    expect(isInsideDragged({ type: 'node', id: 'intake' }, slot([0]))).toBe(false);
    expect(isInsideDragged({ type: 'node', id: 'x' }, branchOver('small'))).toBe(false);
    expect(isInsideDragged({ type: 'step', id: 'a' }, stage('intake'))).toBe(false);
  });
});

describe('resolveDrop: palette', () => {
  const flow = twoStepFlow();

  it('inserts nodes on connectors', () => {
    expect(resolveDrop(flow, { type: 'palette-node', kind: 'stage' }, slot([1]))).toEqual({
      ok: true,
      plan: { type: 'insertNode', at: [1], kind: 'stage' },
      indicator: { type: 'slot', path: [1] },
    });
  });

  it('rejects End in the middle and anything after an End', () => {
    expect(resolveDrop(flow, { type: 'palette-node', kind: 'end' }, slot([1]))).toEqual({
      ok: false,
      reason: 'END_NOT_LAST',
    });
    expect(resolveDrop(flow, { type: 'palette-node', kind: 'stage' }, slot([4]))).toEqual({
      ok: false,
      reason: 'AFTER_END',
    });
    expect(resolveDrop(flow, { type: 'palette-node', kind: 'end' }, slot([1, 0, 1]))).toMatchObject({ ok: true });
  });

  it('rejects nodes dropped on stages and missing sequences', () => {
    expect(resolveDrop(flow, { type: 'palette-node', kind: 'stage' }, stage('intake'))).toEqual({
      ok: false,
      reason: 'NODE_NEEDS_CONNECTOR',
    });
    expect(resolveDrop(flow, { type: 'palette-node', kind: 'stage' }, slot([0, 0, 0]))).toEqual({
      ok: false,
      reason: 'GONE',
    });
  });

  it('inserts steps into stages, before or after the hovered row', () => {
    const drag = { type: 'palette-step', stepKey: 'approval' } as const;
    expect(resolveDrop(flow, drag, stage('intake'))).toMatchObject({
      plan: { at: { stage: [0], index: 3 } },
      indicator: { type: 'step-gap', index: 3 },
    });
    expect(resolveDrop(flow, drag, stepOver('b', 'intake'), 'before')).toMatchObject({ plan: { at: { index: 1 } } });
    expect(resolveDrop(flow, drag, stepOver('b', 'intake'), 'after')).toMatchObject({ plan: { at: { index: 2 } } });
    expect(resolveDrop(flow, drag, slot([1]))).toEqual({ ok: false, reason: 'STEP_NEEDS_STAGE' });
    expect(resolveDrop(flow, drag, stage('amount'))).toEqual({ ok: false, reason: 'GONE' });
  });
});

describe('resolveDrop: moving', () => {
  const flow = twoStepFlow();

  it('reorders steps in a stage with sortable semantics', () => {
    expect(resolveDrop(flow, { type: 'step', id: 'a' }, stepOver('c', 'intake'))).toMatchObject({
      plan: { type: 'moveStep', id: 'a', to: { stage: [0], index: 3 } },
      indicator: { type: 'sorting' },
    });
    expect(resolveDrop(flow, { type: 'step', id: 'c' }, stepOver('a', 'intake'))).toMatchObject({
      plan: { to: { index: 0 } },
    });
    expect(resolveDrop(flow, { type: 'step', id: 'a' }, stepOver('a', 'intake'))).toMatchObject({
      plan: { type: 'noop' },
    });
    expect(resolveDrop(flow, { type: 'step', id: 'c' }, stage('intake'))).toMatchObject({ plan: { type: 'noop' } });
    expect(resolveDrop(flow, { type: 'step', id: 'a' }, stage('intake'))).toMatchObject({
      plan: { type: 'moveStep', to: { index: 3 } },
    });
  });

  it('moves steps across stages', () => {
    expect(resolveDrop(flow, { type: 'step', id: 'a' }, stepOver('mgr.a', 'mgr'), 'after')).toMatchObject({
      plan: { type: 'moveStep', to: { stage: [1, 0, 0], index: 1 } },
      indicator: { type: 'step-gap', stageId: 'mgr', index: 1 },
    });
    expect(resolveDrop(flow, { type: 'step', id: 'gone' }, stage('mgr'))).toEqual({ ok: false, reason: 'GONE' });
  });

  it('moves nodes between connectors', () => {
    expect(resolveDrop(flow, { type: 'node', id: 'intake' }, slot([3]))).toMatchObject({
      plan: { type: 'moveNode', id: 'intake', to: [3] },
    });
    expect(resolveDrop(flow, { type: 'node', id: 'intake' }, slot([1]))).toMatchObject({ plan: { type: 'noop' } });
    expect(resolveDrop(flow, { type: 'node', id: 'amount' }, slot([1, 0, 0], ['amount']))).toEqual({
      ok: false,
      reason: 'INTO_ITSELF',
    });
    expect(resolveDrop(flow, { type: 'node', id: 'intake' }, slot([4]))).toEqual({ ok: false, reason: 'AFTER_END' });
    expect(resolveDrop(flow, { type: 'node', id: 'E' }, slot([1]))).toEqual({ ok: false, reason: 'END_NOT_LAST' });
    expect(resolveDrop(flow, { type: 'node', id: 'E' }, slot([1, 0, 1]))).toMatchObject({ ok: true });
    expect(resolveDrop(flow, { type: 'node', id: 'gone' }, slot([0]))).toEqual({ ok: false, reason: 'GONE' });
  });

  it('reorders branches only within their decision', () => {
    expect(resolveDrop(flow, { type: 'branch', id: 'small' }, branchOver('large'))).toMatchObject({
      plan: { type: 'moveBranch', id: 'small', to: 2 },
    });
    expect(resolveDrop(flow, { type: 'branch', id: 'large' }, branchOver('small'))).toMatchObject({ plan: { to: 0 } });
    expect(resolveDrop(flow, { type: 'branch', id: 'small' }, branchOver('small'))).toMatchObject({
      plan: { type: 'noop' },
    });
    expect(resolveDrop(flow, { type: 'branch', id: 'small' }, branchOver('x', 'other'))).toEqual({
      ok: false,
      reason: 'OTHER_DECISION',
    });
    expect(resolveDrop(flow, { type: 'branch', id: 'small' }, slot([0]))).toEqual({
      ok: false,
      reason: 'OTHER_DECISION',
    });
    expect(resolveDrop(flow, { type: 'branch', id: 'gone' }, branchOver('small'))).toEqual({
      ok: false,
      reason: 'GONE',
    });
  });
});
