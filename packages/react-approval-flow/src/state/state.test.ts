import {
  type DecisionNode,
  type Flow,
  type StageNode,
  createStage,
  getSequence,
  locate,
} from '@usmansaleem10/approval-flow-core';
import { describe, expect, it } from 'vitest';

import { testFlow } from '../test/fixtures.js';
import { type EditorState, createEditorState, editorReducer, nudge } from './editorReducer.js';
import { COALESCE_MS, HISTORY_LIMIT, canRedo, canUndo, createHistory, push, redo, undo } from './history.js';
import { flattenTree, navigate, nodeInsertionPoint, selectionAfterRemoval, stepInsertionPoint } from './treeOrder.js';

const ids = (flow: Flow) => flow.nodes.map((n) => n.id);
const run = (state: EditorState, ...actions: Parameters<typeof editorReducer>[1][]) =>
  actions.reduce(editorReducer, state);

describe('history', () => {
  it('pushes, undoes and redoes', () => {
    let h = createHistory(1);
    h = push(h, 2);
    h = push(h, 3);
    expect(canUndo(h)).toBe(true);
    h = undo(h);
    expect(h.present).toBe(2);
    expect(canRedo(h)).toBe(true);
    h = redo(h);
    expect(h.present).toBe(3);
    expect(redo(h)).toBe(h);
    expect(undo(createHistory(1))).toEqual(createHistory(1));
  });

  it('ignores no-op pushes and clears the future on a new change', () => {
    const h = push(createHistory(1), 2);
    expect(push(h, 2)).toBe(h);
    const branched = push(undo(h), 5);
    expect(branched.future).toEqual([]);
  });

  it('merges changes with the same key inside the window', () => {
    let h = createHistory('a');
    h = push(h, 'ab', { coalesceKey: 'name', now: 1000 });
    h = push(h, 'abc', { coalesceKey: 'name', now: 1000 + COALESCE_MS - 1 });
    expect(h.past).toEqual(['a']);
    h = push(h, 'abcd', { coalesceKey: 'name', now: 1000 + 3 * COALESCE_MS });
    expect(h.past).toEqual(['a', 'abc']);
    h = push(h, 'x', { coalesceKey: 'other', now: 1000 + 3 * COALESCE_MS });
    expect(h.past).toHaveLength(3);
  });

  it('caps the number of entries', () => {
    let h = createHistory(0);
    for (let i = 1; i <= HISTORY_LIMIT + 20; i++) h = push(h, i);
    expect(h.past).toHaveLength(HISTORY_LIMIT);
  });
});

describe('tree order', () => {
  const flow = testFlow();
  const entries = flattenTree(flow);

  it('flattens items in reading order with levels and parents', () => {
    expect(entries.map((e) => `${e.id}:${e.level}:${e.parentId ?? '-'}`)).toEqual([
      'intake:1:-',
      'intake.a:2:intake',
      'amount:1:-',
      'small:2:amount',
      'mgr:3:small',
      'mgr.a:4:mgr',
      'large:2:amount',
      'fin:3:large',
      'fin.a:4:fin',
      'release:1:-',
      'release.n:2:release',
    ]);
  });

  it('navigates', () => {
    expect(navigate(entries, null, 'next')).toBe('intake');
    expect(navigate(entries, null, 'previous')).toBe('release.n');
    expect(navigate(entries, 'intake', 'previous')).toBeNull();
    expect(navigate(entries, 'amount', 'firstChild')).toBe('small');
    expect(navigate(entries, 'intake.a', 'firstChild')).toBeNull();
    expect(navigate(entries, 'mgr', 'parent')).toBe('small');
    expect(navigate(entries, 'intake', 'parent')).toBeNull();
    expect(navigate(entries, 'mgr', 'first')).toBe('intake');
    expect(navigate(entries, 'mgr', 'last')).toBe('release.n');
    expect(navigate([], 'x', 'next')).toBeNull();
  });

  it('selects the next surviving item after a removal', () => {
    const after: Flow = { ...flow, nodes: flow.nodes.filter((n) => n.id !== 'amount') };
    expect(selectionAfterRemoval(flow, after, 'amount')).toBe('release');
    const last: Flow = { ...flow, nodes: flow.nodes.slice(0, 2) };
    expect(selectionAfterRemoval(flow, last, 'release')).toBe('fin.a');
    expect(selectionAfterRemoval(flow, flow, 'missing')).toBeNull();
    expect(selectionAfterRemoval(flow, { ...flow, nodes: [] }, 'intake')).toBeNull();
  });

  it('finds where click-inserted nodes go', () => {
    expect(nodeInsertionPoint(flow, null, 'stage')).toEqual([3]);
    expect(nodeInsertionPoint(flow, 'intake', 'decision')).toEqual([1]);
    expect(nodeInsertionPoint(flow, 'intake.a', 'stage')).toEqual([1]);
    expect(nodeInsertionPoint(flow, 'small', 'stage')).toEqual([1, 0, 1]);
    expect(nodeInsertionPoint(flow, 'intake', 'end')).toEqual([3]);
    const ended: Flow = { ...flow, nodes: [...flow.nodes, { kind: 'end', id: 'E' }] };
    expect(nodeInsertionPoint(ended, null, 'end')).toBeNull();
    expect(nodeInsertionPoint(ended, 'E', 'stage')).toEqual([3]);
  });

  it('finds where click-inserted steps go', () => {
    expect(stepInsertionPoint(flow, 'intake.a')).toEqual({ type: 'step', at: { stage: [0], index: 1 } });
    expect(stepInsertionPoint(flow, 'intake')).toEqual({ type: 'step', at: { stage: [0], index: 1 } });
    expect(stepInsertionPoint(flow, 'amount')).toEqual({ type: 'newStage', at: [2] });
    expect(stepInsertionPoint(flow, null)).toEqual({ type: 'newStage', at: [3] });
  });
});

describe('editorReducer', () => {
  const initial = () => createEditorState(testFlow());

  it('selects and deselects', () => {
    const s = run(initial(), { type: 'select', id: 'intake' });
    expect(s.selectedId).toBe('intake');
    expect(editorReducer(s, { type: 'select', id: 'intake' })).toBe(s);
  });

  it('inserts and selects new items', () => {
    const stage = createStage({ title: 'X' });
    const s = run(initial(), { type: 'insertNode', at: [0], node: stage });
    expect(ids(s.history.present)[0]).toBe(stage.id);
    expect(s.selectedId).toBe(stage.id);
  });

  it('ignores invalid operations instead of throwing', () => {
    const s = initial();
    expect(editorReducer(s, { type: 'insertNode', at: [9, 9, 9], node: createStage() })).toBe(s);
    expect(editorReducer(s, { type: 'moveNode', id: 'amount', to: [1, 0, 0] })).toBe(s);
    expect(editorReducer(s, { type: 'moveNode', id: 'nope', to: [0] })).toBe(s);
    expect(editorReducer(s, { type: 'moveStep', id: 'intake', to: { stage: [0], index: 0 } })).toBe(s);
    expect(editorReducer(s, { type: 'moveBranch', id: 'intake', to: 0 })).toBe(s);
    expect(editorReducer(s, { type: 'addBranch', decisionId: 'intake' })).toBe(s);
    expect(editorReducer(s, { type: 'duplicate', id: 'small' })).toBe(s);
    expect(editorReducer(s, { type: 'duplicate', id: 'nope' })).toBe(s);
  });

  it('moves nodes, steps and branches by id', () => {
    let s = run(initial(), { type: 'moveNode', id: 'intake', to: [3] });
    expect(ids(s.history.present)).toEqual(['amount', 'release', 'intake']);
    s = run(s, { type: 'moveStep', id: 'release.n', to: { stage: [2], index: 0 } });
    expect(locate(s.history.present, 'release.n')).toMatchObject({ path: { stage: [2], index: 0 } });
    s = run(s, { type: 'moveBranch', id: 'small', to: 2 });
    expect(locate(s.history.present, 'small')).toMatchObject({ index: 1 });
  });

  it('inserts a stage around a step', () => {
    const step = { kind: 'task', id: 't', caption: 'T', action: 'a' } as const;
    const s = run(initial(), { type: 'insertStageWithStep', at: [3], step });
    expect(s.history.present.nodes[3]).toMatchObject({ kind: 'stage', steps: [step] });
    expect(s.selectedId).toBe('t');
  });

  it('removes items and moves the selection', () => {
    const s = run(initial(), { type: 'select', id: 'mgr' }, { type: 'remove', id: 'small' });
    expect(locate(s.history.present, 'small')).toBeNull();
    expect(s.selectedId).toBe('large');
    const t = run(initial(), { type: 'select', id: 'release' }, { type: 'remove', id: 'intake' });
    expect(t.selectedId).toBe('release');
  });

  it('duplicates nodes and steps next to the original', () => {
    let s = run(initial(), { type: 'duplicate', id: 'intake' });
    expect(s.history.present.nodes[1]).toMatchObject({ kind: 'stage', title: 'Intake' });
    expect(s.selectedId).not.toBe('intake');
    s = run(s, { type: 'duplicate', id: 'release.n' });
    expect((s.history.present.nodes[3] as StageNode).steps).toHaveLength(2);
    const ended = createEditorState({ ...testFlow(), nodes: [{ kind: 'end', id: 'E' }] });
    expect(editorReducer(ended, { type: 'duplicate', id: 'E' })).toBe(ended);
  });

  it('adds branches before the default and sets the default branch', () => {
    let s = run(initial(), { type: 'addBranch', decisionId: 'amount' });
    const branches = (s.history.present.nodes[1] as DecisionNode).branches;
    expect(branches).toHaveLength(3);
    expect(branches[2]?.id).toBe('large');
    s = run(s, { type: 'setDefaultBranch', id: 'small' });
    const after = (s.history.present.nodes[1] as DecisionNode).branches;
    expect(after.filter((b) => b.condition === null).map((b) => b.id)).toEqual(['small']);
  });

  it('updates nodes, steps, branches and metadata, merging rapid edits', () => {
    let s = run(
      initial(),
      { type: 'updateNode', id: 'intake', updater: (n) => ({ ...n, title: 'I' }), field: 'title' },
      { type: 'updateNode', id: 'intake', updater: (n) => ({ ...n, title: 'In' }), field: 'title' },
    );
    expect(s.history.past).toHaveLength(1);
    s = run(
      s,
      { type: 'updateStep', id: 'intake.a', updater: (st) => ({ ...st, caption: 'C' }) },
      { type: 'updateBranch', id: 'small', updater: (b) => ({ ...b, label: 'S' }) },
      { type: 'updateMeta', patch: { name: 'N' } },
    );
    expect(s.history.present.name).toBe('N');
    expect(s.history.past).toHaveLength(4);
  });

  it('undoes and redoes, dropping a selection that no longer exists', () => {
    const stage = createStage({ title: 'X' });
    let s = run(initial(), { type: 'insertNode', at: [0], node: stage });
    s = run(s, { type: 'undo' });
    expect(s.selectedId).toBeNull();
    s = run(s, { type: 'redo' });
    expect(ids(s.history.present)[0]).toBe(stage.id);
    expect(run(s, { type: 'redo' })).toBe(s);
    const fresh = initial();
    expect(run(fresh, { type: 'undo' })).toBe(fresh);
  });

  it('replaces the flow', () => {
    const s = run(
      initial(),
      { type: 'select', id: 'intake' },
      { type: 'replaceFlow', flow: { ...testFlow(), nodes: [] } },
    );
    expect(s.history.present.nodes).toEqual([]);
    expect(s.selectedId).toBeNull();
  });
});

describe('nudge', () => {
  const flow = testFlow();

  it('moves nodes within their sequence and stops at the ends', () => {
    expect(ids(nudge(flow, 'release', -1))).toEqual(['intake', 'release', 'amount']);
    expect(nudge(flow, 'intake', -1)).toBe(flow);
    expect(nudge(flow, 'release', 1)).toBe(flow);
    expect(nudge(flow, 'missing', 1)).toBe(flow);
  });

  it('moves branches left and right', () => {
    const moved = nudge(flow, 'large', -1);
    expect(locate(moved, 'large')).toMatchObject({ index: 0 });
    expect(nudge(flow, 'small', -1)).toBe(flow);
    expect(nudge(flow, 'large', 1)).toBe(flow);
  });

  it('moves steps within a stage and across stage boundaries in reading order', () => {
    const twoSteps: Flow = {
      ...flow,
      nodes: [
        {
          kind: 'stage',
          id: 's',
          title: 'S',
          steps: [
            { kind: 'task', id: 'a', caption: 'a', action: 'x' },
            { kind: 'task', id: 'b', caption: 'b', action: 'x' },
          ],
        },
      ],
    };
    expect(locate(nudge(twoSteps, 'a', 1), 'a')).toMatchObject({ path: { index: 1 } });
    expect(locate(nudge(twoSteps, 'b', -1), 'b')).toMatchObject({ path: { index: 0 } });
    expect(nudge(twoSteps, 'a', -1)).toBe(twoSteps);
    expect(nudge(twoSteps, 'b', 1)).toBe(twoSteps);

    const down = nudge(flow, 'intake.a', 1);
    expect(locate(down, 'intake.a')).toMatchObject({ path: { stage: [1, 0, 0], index: 0 } });
    const up = nudge(flow, 'release.n', -1);
    expect(locate(up, 'release.n')).toMatchObject({ path: { stage: [1, 1, 0], index: 1 } });
    expect(getSequence(up, []).length).toBe(3);
  });
});
