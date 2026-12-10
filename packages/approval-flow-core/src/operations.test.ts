import { describe, expect, it } from 'vitest';

import {
  addBranch,
  adjustPathAfterRemoval,
  canInsertNode,
  canMoveNode,
  insertNode,
  insertStep,
  isNoopNodeMove,
  moveBranch,
  moveNode,
  moveStep,
  removeBranch,
  removeById,
  removeNode,
  removeStep,
  setDefaultBranch,
  updateBranch,
  updateFlowMeta,
  updateNode,
  updateSequence,
  updateStep,
} from './operations.js';
import {
  approval,
  between,
  branch,
  decision,
  end,
  flowOf,
  ids,
  notify,
  sampleFlow,
  stage,
} from './test/fixtures.js';
import { getSequence, getStage } from './tree.js';
import type { ApprovalStep, StageNode } from './types.js';

const deepFreeze = <T>(value: T): T => {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
};

/** Every operation must leave its input untouched; frozen inputs make mutation throw. */
const frozenSample = () => deepFreeze(sampleFlow());

describe('insertNode', () => {
  it('inserts into the root and into branches', () => {
    const flow = frozenSample();
    const a = insertNode(flow, [0], stage('NEW'));
    expect(ids(a.nodes)).toEqual(['NEW', 'S1', 'D1', 'S4']);
    const b = insertNode(flow, [1, 0, 1], stage('NEW'));
    expect(ids(getSequence(b, [1, 0]))).toEqual(['S2', 'NEW']);
  });

  it('shares untouched subtrees with the input', () => {
    const flow = frozenSample();
    const next = insertNode(flow, [1, 0, 0], stage('NEW'));
    expect(next.nodes[0]).toBe(flow.nodes[0]);
    expect(next.nodes[2]).toBe(flow.nodes[2]);
    expect(next.nodes[1]).not.toBe(flow.nodes[1]);
  });

  it('allows End only at the end of a sequence', () => {
    const flow = frozenSample();
    expect(ids(insertNode(flow, [3], end('E')).nodes)).toEqual(['S1', 'D1', 'S4', 'E']);
    expect(() => insertNode(flow, [1], end('E'))).toThrow(/last node/);
    expect(() => insertNode(flow, [1, 1, 2], stage('X'))).toThrow(/follow an End/);
    expect(() => insertNode(flow, [1, 1, 2], end('E'))).toThrow(/follow an End/);
  });

  it('rejects out of range gaps', () => {
    expect(() => insertNode(frozenSample(), [9], stage('X'))).toThrow(/outside/);
  });
});

describe('canInsertNode', () => {
  it('explains why a position is invalid', () => {
    const flow = sampleFlow();
    expect(canInsertNode(flow, [0], 'stage')).toEqual({ ok: true });
    expect(canInsertNode(flow, [0], 'end')).toMatchObject({ ok: false });
    expect(canInsertNode(flow, [1, 1, 2], 'decision')).toMatchObject({ ok: false, reason: 'Nothing can follow an End.' });
    expect(canInsertNode(flow, [1, 1, 1], 'stage')).toEqual({ ok: true });
    expect(canInsertNode(flow, [0, 0, 0], 'stage')).toMatchObject({ ok: false });
    expect(canInsertNode(flow, [8], 'stage')).toMatchObject({ ok: false });
  });
});

describe('removeNode', () => {
  it('removes a node with its subtree', () => {
    const next = removeNode(frozenSample(), [1]);
    expect(ids(next.nodes)).toEqual(['S1', 'S4']);
  });
  it('throws for a missing node', () => {
    expect(() => removeNode(frozenSample(), [5])).toThrow();
  });
});

describe('moveNode', () => {
  it('moves down within a sequence (gap is pre-move)', () => {
    const next = moveNode(frozenSample(), [0], [3]);
    expect(ids(next.nodes)).toEqual(['D1', 'S4', 'S1']);
  });

  it('moves up within a sequence', () => {
    const next = moveNode(frozenSample(), [2], [0]);
    expect(ids(next.nodes)).toEqual(['S4', 'S1', 'D1']);
  });

  it('returns the same flow for no-op moves', () => {
    const flow = frozenSample();
    expect(moveNode(flow, [0], [0])).toBe(flow);
    expect(moveNode(flow, [0], [1])).toBe(flow);
  });

  it('moves a stage from the root into a branch, adjusting for the removal', () => {
    const next = moveNode(frozenSample(), [0], [1, 0, 1]);
    expect(ids(next.nodes)).toEqual(['D1', 'S4']);
    expect(ids(getSequence(next, [0, 0]))).toEqual(['S2', 'S1']);
  });

  it('moves a nested stage out to the root below the decision', () => {
    const next = moveNode(frozenSample(), [1, 0, 0], [2]);
    expect(ids(next.nodes)).toEqual(['S1', 'D1', 'S2', 'S4']);
    expect(getSequence(next, [1, 0])).toEqual([]);
  });

  it('moves a whole decision with its subtree', () => {
    const next = moveNode(frozenSample(), [1], [3]);
    expect(ids(next.nodes)).toEqual(['S1', 'S4', 'D1']);
    expect(ids(getSequence(next, [2, 1]))).toEqual(['S3', 'END1']);
  });

  it('refuses to move a decision into its own branch', () => {
    expect(() => moveNode(frozenSample(), [1], [1, 0, 0])).toThrow(/own branch/);
    expect(canMoveNode(sampleFlow(), [1], [1, 0, 0])).toMatchObject({ ok: false });
  });

  it('refuses to place anything after an End', () => {
    expect(() => moveNode(frozenSample(), [0], [1, 1, 2])).toThrow(/follow an End/);
    expect(canMoveNode(sampleFlow(), [0], [1, 1, 2])).toMatchObject({ ok: false });
  });

  it('can move an End to the end of another sequence', () => {
    const next = moveNode(frozenSample(), [1, 1, 1], [3]);
    expect(ids(next.nodes)).toEqual(['S1', 'D1', 'S4', 'END1']);
    expect(canMoveNode(sampleFlow(), [1, 1, 1], [3])).toEqual({ ok: true });
    expect(canMoveNode(sampleFlow(), [1, 1, 1], [0])).toMatchObject({ ok: false });
  });

  it('reports missing sources', () => {
    expect(canMoveNode(sampleFlow(), [9], [0])).toMatchObject({ ok: false });
    expect(canMoveNode(sampleFlow(), [0], [1])).toEqual({ ok: true });
  });
});

describe('adjustPathAfterRemoval / isNoopNodeMove', () => {
  it('shifts later siblings and their descendants', () => {
    expect(adjustPathAfterRemoval([3], [1])).toEqual([2]);
    expect(adjustPathAfterRemoval([1], [1])).toEqual([1]);
    expect(adjustPathAfterRemoval([0], [1])).toEqual([0]);
    expect(adjustPathAfterRemoval([2, 0, 1], [0])).toEqual([1, 0, 1]);
    expect(adjustPathAfterRemoval([2, 0, 1], [3, 0, 0])).toEqual([2, 0, 1]);
    expect(adjustPathAfterRemoval([1, 0, 3], [1, 0, 1])).toEqual([1, 0, 2]);
  });
  it('detects no-op moves', () => {
    expect(isNoopNodeMove([1], [1])).toBe(true);
    expect(isNoopNodeMove([1], [2])).toBe(true);
    expect(isNoopNodeMove([1], [3])).toBe(false);
    expect(isNoopNodeMove([1], [1, 0, 0])).toBe(false);
  });
});

describe('updateNode', () => {
  it('updates by id anywhere in the tree', () => {
    const next = updateNode<StageNode>(frozenSample(), 'S3', (s) => ({ ...s, title: 'Renamed' }));
    expect(getStage(next, [1, 1, 0]).title).toBe('Renamed');
  });
  it('refuses to change kind or id, and unknown ids', () => {
    const flow = frozenSample();
    expect(() => updateNode(flow, 'S1', () => end('S1'))).toThrow(/kind or id/);
    expect(() => updateNode(flow, 'S1', (n) => ({ ...n, id: 'other' }))).toThrow(/kind or id/);
    expect(() => updateNode(flow, 'missing', (n) => n)).toThrow(/No node/);
  });
  it('returns an equal flow when the updater returns the same node', () => {
    const flow = frozenSample();
    expect(updateNode(flow, 'S1', (n) => n).nodes).toBe(flow.nodes);
  });
});

describe('steps', () => {
  it('inserts and removes steps', () => {
    const flow = frozenSample();
    const added = insertStep(flow, { stage: [0], index: 0 }, notify('N'));
    expect(ids(getStage(added, [0]).steps)).toEqual(['N', 'S1.a']);
    expect(ids(getStage(removeStep(added, { stage: [0], index: 1 }), [0]).steps)).toEqual(['N']);
    expect(() => insertStep(flow, { stage: [1], index: 0 }, notify('N'))).toThrow(/decision/);
    expect(() => insertStep(flow, { stage: [0], index: 5 }, notify('N'))).toThrow(/outside/);
    expect(() => removeStep(flow, { stage: [0], index: 5 })).toThrow(/No step/);
  });

  it('reorders within a stage using pre-move gaps', () => {
    const flow = deepFreeze(flowOf(stage('S', [approval('a'), approval('b'), approval('c')])));
    expect(ids(getStage(moveStep(flow, { stage: [0], index: 0 }, { stage: [0], index: 3 }), [0]).steps)).toEqual(['b', 'c', 'a']);
    expect(ids(getStage(moveStep(flow, { stage: [0], index: 2 }, { stage: [0], index: 0 }), [0]).steps)).toEqual(['c', 'a', 'b']);
    expect(moveStep(flow, { stage: [0], index: 1 }, { stage: [0], index: 2 })).toBe(flow);
    expect(moveStep(flow, { stage: [0], index: 1 }, { stage: [0], index: 1 })).toBe(flow);
  });

  it('moves steps across stages, including into branches', () => {
    const next = moveStep(frozenSample(), { stage: [2], index: 1 }, { stage: [1, 0, 0], index: 0 });
    expect(ids(getStage(next, [2]).steps)).toEqual(['S4.a']);
    expect(ids(getStage(next, [1, 0, 0]).steps)).toEqual(['S4.n', 'S2.a']);
  });

  it('rejects invalid step moves', () => {
    const flow = frozenSample();
    expect(() => moveStep(flow, { stage: [0], index: 4 }, { stage: [2], index: 0 })).toThrow(/No step/);
    expect(() => moveStep(flow, { stage: [0], index: 0 }, { stage: [2], index: 9 })).toThrow(/outside/);
  });

  it('updates a step by id and guards kind and id', () => {
    const flow = frozenSample();
    const next = updateStep<ApprovalStep>(flow, 'S2.a', (s) => ({ ...s, minApprovals: 2 }));
    expect((getStage(next, [1, 0, 0]).steps[0] as ApprovalStep).minApprovals).toBe(2);
    expect(() => updateStep(flow, 'S2.a', () => notify('S2.a'))).toThrow(/kind or id/);
    expect(() => updateStep(flow, 'S1', (s) => s)).toThrow(/No step/);
  });
});

describe('branches', () => {
  it('adds a branch before the default branch by default', () => {
    const next = addBranch(frozenSample(), [1], branch('NEW', between(5000, 9000)));
    expect(ids((next.nodes[1] as { branches: { id: string }[] }).branches)).toEqual(['B1', 'NEW', 'B2']);
  });

  it('adds a branch at an explicit index or the end when no default exists', () => {
    const flow = deepFreeze(flowOf(decision('D', [branch('a', between(0, 1)), branch('b', between(1, 2))])));
    expect(ids((addBranch(flow, [0], branch('c', null)).nodes[0] as { branches: { id: string }[] }).branches)).toEqual(['a', 'b', 'c']);
    expect(ids((addBranch(flow, [0], branch('c', null), 0).nodes[0] as { branches: { id: string }[] }).branches)).toEqual(['c', 'a', 'b']);
  });

  it('removes and reorders branches', () => {
    const flow = frozenSample();
    const removed = removeBranch(flow, [1], 0);
    expect(ids((removed.nodes[1] as { branches: { id: string }[] }).branches)).toEqual(['B2']);
    const moved = moveBranch(flow, [1], 0, 2);
    expect(ids((moved.nodes[1] as { branches: { id: string }[] }).branches)).toEqual(['B2', 'B1']);
    const movedBack = moveBranch(moved, [1], 1, 0);
    expect(ids((movedBack.nodes[1] as { branches: { id: string }[] }).branches)).toEqual(['B1', 'B2']);
    expect(moveBranch(flow, [1], 0, 1)).toBe(flow);
    expect(() => moveBranch(flow, [1], 5, 0)).toThrow(/No branch/);
    expect(() => removeBranch(flow, [1], 5)).toThrow(/No branch/);
    expect(() => moveBranch(flow, [0], 0, 1)).toThrow(/is a stage/);
  });

  it('updates a branch by id', () => {
    const next = updateBranch(frozenSample(), 'B1', (b) => ({ ...b, label: 'Small' }));
    expect((next.nodes[1] as { branches: { label: string }[] }).branches[0]?.label).toBe('Small');
    expect(() => updateBranch(frozenSample(), 'B1', (b) => ({ ...b, id: 'x' }))).toThrow(/branch id/);
    expect(() => updateBranch(frozenSample(), 'S1', (b) => b)).toThrow(/No branch/);
  });

  it('moves the default flag so exactly one branch is the default', () => {
    const next = setDefaultBranch(frozenSample(), 'B1', between(5000, 10000));
    const [b1, b2] = (next.nodes[1] as { branches: { condition: unknown }[] }).branches;
    expect(b1?.condition).toBeNull();
    expect(b2?.condition).toEqual(between(5000, 10000));
    expect(() => setDefaultBranch(frozenSample(), 'S1', null)).toThrow(/No branch/);
  });
});

describe('removeById / meta / updateSequence', () => {
  it('removes any kind of item by id', () => {
    const flow = frozenSample();
    expect(ids(removeById(flow, 'D1').nodes)).toEqual(['S1', 'S4']);
    expect(ids(getStage(removeById(flow, 'S4.n'), [2]).steps)).toEqual(['S4.a']);
    expect((removeById(flow, 'B1').nodes[1] as { branches: unknown[] }).branches).toHaveLength(1);
    expect(removeById(flow, 'missing')).toBe(flow);
  });

  it('updates flow metadata', () => {
    expect(updateFlowMeta(frozenSample(), { name: 'PO' }).name).toBe('PO');
  });

  it('replaces a sequence and validates the path', () => {
    const next = updateSequence(frozenSample(), [1, 0], () => []);
    expect(getSequence(next, [1, 0])).toEqual([]);
    expect(() => updateSequence(frozenSample(), [0, 0], (s) => s)).toThrow();
  });
});
