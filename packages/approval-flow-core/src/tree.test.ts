import { describe, expect, it } from 'vitest';

import { approval, flowOf, sampleFlow, stage } from './test/fixtures.js';
import {
  FlowOperationError,
  allSteps,
  ancestorsOf,
  findBranch,
  findNode,
  findStep,
  getDecision,
  getNode,
  getSequence,
  getStage,
  indexOf,
  isTerminated,
  isWithin,
  locate,
  pathsEqual,
  sequenceOf,
  walkNodes,
} from './tree.js';

describe('path helpers', () => {
  it('splits node paths into sequence and index', () => {
    expect(sequenceOf([1, 0, 2])).toEqual([1, 0]);
    expect(indexOf([1, 0, 2])).toBe(2);
    expect(() => indexOf([])).toThrow(FlowOperationError);
  });

  it('compares and nests paths', () => {
    expect(pathsEqual([1, 2], [1, 2])).toBe(true);
    expect(pathsEqual([1, 2], [1])).toBe(false);
    expect(isWithin([1, 0, 0], [1])).toBe(true);
    expect(isWithin([1], [1])).toBe(true);
    expect(isWithin([2, 0, 0], [1])).toBe(false);
    expect(isWithin([1], [1, 0, 0])).toBe(false);
  });
});

describe('reading', () => {
  const flow = sampleFlow();

  it('resolves sequences and nodes by path', () => {
    expect(getSequence(flow, []).length).toBe(3);
    expect(getSequence(flow, [1, 1]).map((n) => n.id)).toEqual(['S3', 'END1']);
    expect(getNode(flow, [1, 0, 0]).id).toBe('S2');
    expect(getStage(flow, [2]).id).toBe('S4');
    expect(getDecision(flow, [1]).id).toBe('D1');
  });

  it('throws typed errors for bad paths', () => {
    expect(() => getSequence(flow, [1])).toThrow(/Not a sequence path/);
    expect(() => getSequence(flow, [0, 0])).toThrow(expect.objectContaining({ code: 'NOT_A_DECISION' }));
    expect(() => getSequence(flow, [1, 5])).toThrow(/No branch/);
    expect(() => getSequence(flow, [9, 0])).toThrow(expect.objectContaining({ code: 'INVALID_PATH' }));
    expect(() => getNode(flow, [7])).toThrow(/No node/);
    expect(() => getStage(flow, [1])).toThrow(expect.objectContaining({ code: 'NOT_A_STAGE' }));
    expect(() => getDecision(flow, [0])).toThrow(expect.objectContaining({ code: 'NOT_A_DECISION' }));
  });
});

describe('walking and lookup', () => {
  const flow = sampleFlow();

  it('walks nodes in visual pre-order with depth', () => {
    const visits = [...walkNodes(flow.nodes)].map((v) => `${v.node.id}@${v.depth}:${v.path.join('.')}`);
    expect(visits).toEqual(['S1@0:0', 'D1@0:1', 'S2@1:1.0.0', 'S3@1:1.1.0', 'END1@1:1.1.1', 'S4@0:2']);
  });

  it('locates nodes, steps and branches by id', () => {
    expect(findNode(flow, 'S3')?.path).toEqual([1, 1, 0]);
    expect(findStep(flow, 'S4.n')?.path).toEqual({ stage: [2], index: 1 });
    expect(findBranch(flow, 'B2')).toMatchObject({ decisionPath: [1], index: 1 });
    expect(locate(flow, 'nope')).toBeNull();
    expect(findNode(flow, 'S4.n')).toBeNull();
    expect(findStep(flow, 'S1')).toBeNull();
    expect(findBranch(flow, 'S1')).toBeNull();
  });

  it('lists ancestors of a nested node', () => {
    const chain = ancestorsOf(flow, [1, 1, 0]);
    expect(chain.map((c) => `${c.decision.id}/${c.branch.id}`)).toEqual(['D1/B2']);
    expect(ancestorsOf(flow, [0])).toEqual([]);
  });

  it('lists all steps in order', () => {
    expect(allSteps(flow).map((s) => s.step.id)).toEqual(['S1.a', 'S2.a', 'S3.a', 'S4.a', 'S4.n']);
  });

  it('knows when a sequence is terminated', () => {
    expect(isTerminated(getSequence(flow, [1, 1]))).toBe(true);
    expect(isTerminated(flowOf(stage('X', [approval('x')])).nodes)).toBe(false);
    expect(isTerminated([])).toBe(false);
  });
});
