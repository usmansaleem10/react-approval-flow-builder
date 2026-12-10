import type {
  Branch,
  DecisionNode,
  Flow,
  FlowNode,
  NodePath,
  Sequence,
  SequencePath,
  StageNode,
  Step,
  StepPath,
} from './types.js';

/** Thrown when a path or id does not address what an operation expects. */
export class FlowOperationError extends Error {
  readonly code: FlowOperationErrorCode;
  constructor(code: FlowOperationErrorCode, message: string) {
    super(message);
    this.name = 'FlowOperationError';
    this.code = code;
  }
}

export type FlowOperationErrorCode =
  | 'INVALID_PATH'
  | 'NOT_A_STAGE'
  | 'NOT_A_DECISION'
  | 'NOT_FOUND'
  | 'END_NOT_LAST'
  | 'MOVE_INTO_SELF'
  | 'KIND_CHANGED';

// ---------------------------------------------------------------------------
// Path helpers
// ---------------------------------------------------------------------------

export function sequenceOf(path: NodePath): SequencePath {
  return path.slice(0, -1);
}

export function indexOf(path: NodePath): number {
  const last = path[path.length - 1];
  if (last === undefined) throw new FlowOperationError('INVALID_PATH', 'Empty node path');
  return last;
}

export function childPath(sequence: SequencePath, index: number): NodePath {
  return [...sequence, index];
}

export function branchSequencePath(decision: NodePath, branchIndex: number): SequencePath {
  return [...decision, branchIndex];
}

export function pathsEqual(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

/** True when `path` is `ancestor` itself or lies inside its subtree. */
export function isWithin(path: readonly number[], ancestor: readonly number[]): boolean {
  return ancestor.length <= path.length && ancestor.every((v, i) => v === path[i]);
}

/** Depth of a sequence in the tree: root = 0, a branch of a root decision = 1. */
export function sequenceDepth(path: SequencePath): number {
  return path.length / 2;
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

export function getSequence(flow: Flow, path: SequencePath): Sequence {
  if (path.length % 2 !== 0) {
    throw new FlowOperationError('INVALID_PATH', `Not a sequence path: [${path.join(',')}]`);
  }
  let seq: Sequence = flow.nodes;
  for (let i = 0; i < path.length; i += 2) {
    const decision = asDecision(seq[path[i] ?? -1], path.slice(0, i + 1));
    const branch = decision.branches[path[i + 1] ?? -1];
    if (!branch) {
      throw new FlowOperationError('INVALID_PATH', `No branch at [${path.slice(0, i + 2).join(',')}]`);
    }
    seq = branch.sequence;
  }
  return seq;
}

export function getNode(flow: Flow, path: NodePath): FlowNode {
  const node = getSequence(flow, sequenceOf(path))[indexOf(path)];
  if (!node) throw new FlowOperationError('INVALID_PATH', `No node at [${path.join(',')}]`);
  return node;
}

export function getStage(flow: Flow, path: NodePath): StageNode {
  const node = getNode(flow, path);
  if (node.kind !== 'stage') {
    throw new FlowOperationError('NOT_A_STAGE', `Node at [${path.join(',')}] is a ${node.kind}`);
  }
  return node;
}

export function getDecision(flow: Flow, path: NodePath): DecisionNode {
  return asDecision(getNode(flow, path), path);
}

function asDecision(node: FlowNode | undefined, path: readonly number[]): DecisionNode {
  if (!node) throw new FlowOperationError('INVALID_PATH', `No node at [${path.join(',')}]`);
  if (node.kind !== 'decision') {
    throw new FlowOperationError('NOT_A_DECISION', `Node at [${path.join(',')}] is a ${node.kind}`);
  }
  return node;
}

// ---------------------------------------------------------------------------
// Walking and lookup
// ---------------------------------------------------------------------------

export interface NodeVisit {
  readonly node: FlowNode;
  readonly path: NodePath;
  /** Nesting depth of the sequence the node lives in (root = 0). */
  readonly depth: number;
}

/** Pre-order traversal of every node, in visual top-to-bottom, start-to-end order. */
export function* walkNodes(nodes: Sequence, base: SequencePath = []): Generator<NodeVisit> {
  for (const [index, node] of nodes.entries()) {
    const path = childPath(base, index);
    yield { node, path, depth: sequenceDepth(base) };
    if (node.kind === 'decision') {
      for (const [b, branch] of node.branches.entries()) {
        yield* walkNodes(branch.sequence, branchSequencePath(path, b));
      }
    }
  }
}

export interface NodeLocation {
  readonly kind: 'node';
  readonly node: FlowNode;
  readonly path: NodePath;
}
export interface StepLocation {
  readonly kind: 'step';
  readonly step: Step;
  readonly stage: StageNode;
  readonly path: StepPath;
}
export interface BranchLocation {
  readonly kind: 'branch';
  readonly branch: Branch;
  readonly decision: DecisionNode;
  readonly decisionPath: NodePath;
  readonly index: number;
}
export type ItemLocation = NodeLocation | StepLocation | BranchLocation;

/** Finds any node, step or branch by id. */
export function locate(flow: Flow, id: string): ItemLocation | null {
  for (const { node, path } of walkNodes(flow.nodes)) {
    if (node.id === id) return { kind: 'node', node, path };
    if (node.kind === 'stage') {
      const index = node.steps.findIndex((s) => s.id === id);
      const step = node.steps[index];
      if (step) return { kind: 'step', step, stage: node, path: { stage: path, index } };
    } else if (node.kind === 'decision') {
      const index = node.branches.findIndex((b) => b.id === id);
      const branch = node.branches[index];
      if (branch) return { kind: 'branch', branch, decision: node, decisionPath: path, index };
    }
  }
  return null;
}

export function findNode(flow: Flow, id: string): NodeLocation | null {
  const loc = locate(flow, id);
  return loc?.kind === 'node' ? loc : null;
}

export function findStep(flow: Flow, id: string): StepLocation | null {
  const loc = locate(flow, id);
  return loc?.kind === 'step' ? loc : null;
}

export function findBranch(flow: Flow, id: string): BranchLocation | null {
  const loc = locate(flow, id);
  return loc?.kind === 'branch' ? loc : null;
}

/** Ids of the decisions and branches enclosing a node path, outermost first. */
export function ancestorsOf(flow: Flow, path: NodePath): { decision: DecisionNode; branch: Branch }[] {
  const result: { decision: DecisionNode; branch: Branch }[] = [];
  for (let i = 0; i + 1 < path.length - 1; i += 2) {
    const decision = getDecision(flow, path.slice(0, i + 1));
    const branch = decision.branches[path[i + 1] ?? -1];
    if (branch) result.push({ decision, branch });
  }
  return result;
}

/** Every step of every stage, in visual order. */
export function allSteps(flow: Flow): StepLocation[] {
  const out: StepLocation[] = [];
  for (const { node, path } of walkNodes(flow.nodes)) {
    if (node.kind !== 'stage') continue;
    node.steps.forEach((step, index) => {
      out.push({ kind: 'step', step, stage: node, path: { stage: path, index } });
    });
  }
  return out;
}

export function lastNode(seq: Sequence): FlowNode | undefined {
  return seq[seq.length - 1];
}

/** A sequence that ends with an End node accepts no more nodes after it. */
export function isTerminated(seq: Sequence): boolean {
  return lastNode(seq)?.kind === 'end';
}
