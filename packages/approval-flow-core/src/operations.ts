/**
 * Pure, immutable tree operations. Each returns a new {@link Flow} and shares
 * every untouched subtree with the input (structural sharing), so React can
 * skip re-rendering unchanged nodes by reference.
 *
 * Insertion and move targets are *gaps*: index `i` means "before the item that
 * is at `i` right now"; `length` means "at the end". Moves are expressed in the
 * coordinates of the tree *before* the move, which is what a drop target knows.
 */
import {
  FlowOperationError,
  getDecision,
  getNode,
  getSequence,
  getStage,
  indexOf,
  isWithin,
  locate,
  pathsEqual,
  sequenceOf,
} from './tree.js';
import type {
  Branch,
  DecisionNode,
  Flow,
  FlowNode,
  NodeKind,
  NodePath,
  Sequence,
  SequencePath,
  StageNode,
  Step,
  StepPath,
} from './types.js';

// ---------------------------------------------------------------------------
// Array helpers
// ---------------------------------------------------------------------------

function insertAt<T>(items: readonly T[], index: number, item: T): T[] {
  return [...items.slice(0, index), item, ...items.slice(index)];
}

function removeAt<T>(items: readonly T[], index: number): T[] {
  return [...items.slice(0, index), ...items.slice(index + 1)];
}

function replaceAt<T>(items: readonly T[], index: number, item: T): T[] {
  return items.map((existing, i) => (i === index ? item : existing));
}

function assertGap(length: number, index: number, what: string): void {
  if (!Number.isInteger(index) || index < 0 || index > length) {
    throw new FlowOperationError('INVALID_PATH', `${what} index ${index} is outside 0..${length}`);
  }
}

// ---------------------------------------------------------------------------
// Structural update primitives
// ---------------------------------------------------------------------------

function updateSequenceIn(seq: Sequence, path: SequencePath, fn: (seq: Sequence) => Sequence): Sequence {
  if (path.length === 0) return fn(seq);
  const [nodeIndex = -1, branchIndex = -1, ...rest] = path;
  const node = seq[nodeIndex];
  if (node?.kind !== 'decision') {
    throw new FlowOperationError('NOT_A_DECISION', `No decision at index ${nodeIndex}`);
  }
  const branch = node.branches[branchIndex];
  if (!branch) throw new FlowOperationError('INVALID_PATH', `No branch at index ${branchIndex}`);
  const nextBranch: Branch = { ...branch, sequence: updateSequenceIn(branch.sequence, rest, fn) };
  const nextNode: DecisionNode = { ...node, branches: replaceAt(node.branches, branchIndex, nextBranch) };
  return replaceAt(seq, nodeIndex, nextNode);
}

/** Replaces the sequence at `path` with `fn(sequence)`. */
export function updateSequence(flow: Flow, path: SequencePath, fn: (seq: Sequence) => Sequence): Flow {
  getSequence(flow, path); // validates the path with a precise error
  return { ...flow, nodes: updateSequenceIn(flow.nodes, path, fn) };
}

function updateNodeAt(flow: Flow, path: NodePath, fn: (node: FlowNode) => FlowNode): Flow {
  const index = indexOf(path);
  getNode(flow, path);
  return updateSequence(flow, sequenceOf(path), (seq) => {
    const node = seq[index];
    if (!node) throw new FlowOperationError('INVALID_PATH', `No node at index ${index}`);
    const next = fn(node);
    if (next.kind !== node.kind || next.id !== node.id) {
      throw new FlowOperationError('KIND_CHANGED', 'An update may not change a node kind or id');
    }
    return next === node ? seq : replaceAt(seq, index, next);
  });
}

// ---------------------------------------------------------------------------
// Nodes
// ---------------------------------------------------------------------------

export type InsertCheck = { ok: true } | { ok: false; reason: string };

/**
 * Whether a node of `kind` may be inserted at the gap `at`.
 * End nodes may only close a sequence, and nothing may follow an End.
 */
export function canInsertNode(flow: Flow, at: NodePath, kind: NodeKind): InsertCheck {
  let seq: Sequence;
  try {
    seq = getSequence(flow, sequenceOf(at));
  } catch {
    return { ok: false, reason: 'That position no longer exists.' };
  }
  const index = indexOf(at);
  if (index < 0 || index > seq.length) return { ok: false, reason: 'That position no longer exists.' };
  const terminated = seq[seq.length - 1]?.kind === 'end';
  if (terminated && index === seq.length) {
    return { ok: false, reason: 'Nothing can follow an End.' };
  }
  if (kind === 'end') {
    if (index !== seq.length) return { ok: false, reason: 'End can only be the last node of a path.' };
  }
  return { ok: true };
}

export function insertNode(flow: Flow, at: NodePath, node: FlowNode): Flow {
  const index = indexOf(at);
  const seq = getSequence(flow, sequenceOf(at));
  assertGap(seq.length, index, 'Node');
  const check = canInsertNode(flow, at, node.kind);
  if (!check.ok) throw new FlowOperationError('END_NOT_LAST', check.reason);
  return updateSequence(flow, sequenceOf(at), (s) => insertAt(s, index, node));
}

export function removeNode(flow: Flow, path: NodePath): Flow {
  getNode(flow, path);
  const index = indexOf(path);
  return updateSequence(flow, sequenceOf(path), (seq) => removeAt(seq, index));
}

/**
 * Rewrites a gap path, expressed before `removed` was taken out, into the
 * coordinates of the tree after the removal.
 */
export function adjustPathAfterRemoval(target: NodePath, removed: NodePath): NodePath {
  const parent = sequenceOf(removed);
  const removedIndex = indexOf(removed);
  const depth = parent.length;
  if (target.length <= depth || !isWithin(target.slice(0, depth), parent)) return target;
  const at = target[depth] ?? 0;
  if (at <= removedIndex) return target;
  return [...target.slice(0, depth), at - 1, ...target.slice(depth + 1)];
}

/** Whether moving the node at `from` to the gap `to` would change anything. */
export function isNoopNodeMove(from: NodePath, to: NodePath): boolean {
  if (!pathsEqual(sequenceOf(from), sequenceOf(to))) return false;
  const delta = indexOf(to) - indexOf(from);
  return delta === 0 || delta === 1;
}

export function canMoveNode(flow: Flow, from: NodePath, to: NodePath): InsertCheck {
  let node: FlowNode;
  try {
    node = getNode(flow, from);
  } catch {
    return { ok: false, reason: 'That node no longer exists.' };
  }
  if (to.length > from.length && isWithin(to, from)) {
    return { ok: false, reason: 'A decision cannot be moved into one of its own branches.' };
  }
  if (isNoopNodeMove(from, to)) return { ok: true };
  const without = removeNode(flow, from);
  return canInsertNode(without, adjustPathAfterRemoval(to, from), node.kind);
}

/** Moves a node, with its whole subtree, to the gap `to` (pre-move coordinates). */
export function moveNode(flow: Flow, from: NodePath, to: NodePath): Flow {
  const node = getNode(flow, from);
  if (to.length > from.length && isWithin(to, from)) {
    throw new FlowOperationError('MOVE_INTO_SELF', 'A decision cannot be moved into its own branch');
  }
  getSequence(flow, sequenceOf(to));
  if (isNoopNodeMove(from, to)) return flow;
  const without = removeNode(flow, from);
  return insertNode(without, adjustPathAfterRemoval(to, from), node);
}

/** Replaces a node by id. The updater must keep the node's kind and id. */
export function updateNode<N extends FlowNode>(flow: Flow, id: string, updater: (node: N) => N): Flow {
  const loc = locate(flow, id);
  if (loc?.kind !== 'node') throw new FlowOperationError('NOT_FOUND', `No node with id ${id}`);
  return updateNodeAt(flow, loc.path, (node) => updater(node as N));
}

// ---------------------------------------------------------------------------
// Steps
// ---------------------------------------------------------------------------

function updateStage(flow: Flow, path: NodePath, fn: (stage: StageNode) => StageNode): Flow {
  getStage(flow, path);
  return updateNodeAt(flow, path, (node) => fn(node as StageNode));
}

export function insertStep(flow: Flow, at: StepPath, step: Step): Flow {
  const stage = getStage(flow, at.stage);
  assertGap(stage.steps.length, at.index, 'Step');
  return updateStage(flow, at.stage, (s) => ({ ...s, steps: insertAt(s.steps, at.index, step) }));
}

export function removeStep(flow: Flow, at: StepPath): Flow {
  const stage = getStage(flow, at.stage);
  if (!stage.steps[at.index]) throw new FlowOperationError('INVALID_PATH', 'No step at that index');
  return updateStage(flow, at.stage, (s) => ({ ...s, steps: removeAt(s.steps, at.index) }));
}

/**
 * Moves a step within a stage or across stages. `to.index` is a gap in the
 * target stage before the move.
 */
export function moveStep(flow: Flow, from: StepPath, to: StepPath): Flow {
  const source = getStage(flow, from.stage);
  const step = source.steps[from.index];
  if (!step) throw new FlowOperationError('INVALID_PATH', 'No step at that index');
  const target = getStage(flow, to.stage);
  assertGap(target.steps.length, to.index, 'Step');
  const sameStage = pathsEqual(from.stage, to.stage);
  if (sameStage && (to.index === from.index || to.index === from.index + 1)) return flow;
  const without = removeStep(flow, from);
  const index = sameStage && to.index > from.index ? to.index - 1 : to.index;
  return insertStep(without, { stage: to.stage, index }, step);
}

export function updateStep<S extends Step>(flow: Flow, id: string, updater: (step: S) => S): Flow {
  const loc = locate(flow, id);
  if (loc?.kind !== 'step') throw new FlowOperationError('NOT_FOUND', `No step with id ${id}`);
  return updateStage(flow, loc.path.stage, (stage) => {
    const next = updater(loc.step as S);
    if (next.kind !== loc.step.kind || next.id !== loc.step.id) {
      throw new FlowOperationError('KIND_CHANGED', 'An update may not change a step kind or id');
    }
    return { ...stage, steps: replaceAt(stage.steps, loc.path.index, next) };
  });
}

// ---------------------------------------------------------------------------
// Branches
// ---------------------------------------------------------------------------

function updateDecision(flow: Flow, path: NodePath, fn: (d: DecisionNode) => DecisionNode): Flow {
  getDecision(flow, path);
  return updateNodeAt(flow, path, (node) => fn(node as DecisionNode));
}

/** Adds a branch at gap `index` (defaults to just before the default branch, or the end). */
export function addBranch(flow: Flow, decisionPath: NodePath, branch: Branch, index?: number): Flow {
  const decision = getDecision(flow, decisionPath);
  const defaultIndex = decision.branches.findIndex((b) => b.condition === null);
  const at = index ?? (defaultIndex === -1 ? decision.branches.length : defaultIndex);
  assertGap(decision.branches.length, at, 'Branch');
  return updateDecision(flow, decisionPath, (d) => ({ ...d, branches: insertAt(d.branches, at, branch) }));
}

export function removeBranch(flow: Flow, decisionPath: NodePath, index: number): Flow {
  const decision = getDecision(flow, decisionPath);
  if (!decision.branches[index]) throw new FlowOperationError('INVALID_PATH', 'No branch at that index');
  return updateDecision(flow, decisionPath, (d) => ({ ...d, branches: removeAt(d.branches, index) }));
}

/** Reorders a branch. `to` is a gap before the move (0..branches.length). */
export function moveBranch(flow: Flow, decisionPath: NodePath, from: number, to: number): Flow {
  const decision = getDecision(flow, decisionPath);
  const branch = decision.branches[from];
  if (!branch) throw new FlowOperationError('INVALID_PATH', 'No branch at that index');
  assertGap(decision.branches.length, to, 'Branch');
  if (to === from || to === from + 1) return flow;
  const without = removeAt(decision.branches, from);
  const index = to > from ? to - 1 : to;
  return updateDecision(flow, decisionPath, (d) => ({ ...d, branches: insertAt(without, index, branch) }));
}

export function updateBranch(flow: Flow, id: string, updater: (branch: Branch) => Branch): Flow {
  const loc = locate(flow, id);
  if (loc?.kind !== 'branch') throw new FlowOperationError('NOT_FOUND', `No branch with id ${id}`);
  return updateDecision(flow, loc.decisionPath, (d) => {
    const next = updater(loc.branch);
    if (next.id !== loc.branch.id) {
      throw new FlowOperationError('KIND_CHANGED', 'An update may not change a branch id');
    }
    return { ...d, branches: replaceAt(d.branches, loc.index, next) };
  });
}

/**
 * Makes one branch the default ("otherwise") branch. Any other default branch
 * gets `fallback` as its condition, so the decision keeps exactly one default.
 */
export function setDefaultBranch(flow: Flow, id: string, fallback: Branch['condition']): Flow {
  const loc = locate(flow, id);
  if (loc?.kind !== 'branch') throw new FlowOperationError('NOT_FOUND', `No branch with id ${id}`);
  return updateDecision(flow, loc.decisionPath, (d) => ({
    ...d,
    branches: d.branches.map((b) => {
      if (b.id === id) return { ...b, condition: null };
      return b.condition === null ? { ...b, condition: fallback } : b;
    }),
  }));
}

// ---------------------------------------------------------------------------
// Generic removal by id
// ---------------------------------------------------------------------------

/** Removes a node, step or branch by id. Returns the flow unchanged if not found. */
export function removeById(flow: Flow, id: string): Flow {
  const loc = locate(flow, id);
  if (!loc) return flow;
  switch (loc.kind) {
    case 'node':
      return removeNode(flow, loc.path);
    case 'step':
      return removeStep(flow, loc.path);
    case 'branch':
      return removeBranch(flow, loc.decisionPath, loc.index);
  }
}

/** Renames the flow or changes its document type. */
export function updateFlowMeta(flow: Flow, meta: Partial<Pick<Flow, 'name' | 'documentType'>>): Flow {
  return { ...flow, ...meta };
}
