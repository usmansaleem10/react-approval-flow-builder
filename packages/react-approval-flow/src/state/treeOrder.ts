import {
  type Flow,
  type ItemKind,
  type NodePath,
  type Sequence,
  type StepPath,
  type NodeKind,
  canInsertNode,
  childPath,
  getSequence,
  indexOf,
  isTerminated,
  locate,
  sequenceOf,
} from '@usmansaleem10/approval-flow-core';

export interface TreeEntry {
  readonly id: string;
  readonly kind: ItemKind;
  /** aria-level, starting at 1 for root nodes. */
  readonly level: number;
  readonly parentId: string | null;
}

/** Every selectable item in visual reading order: the order arrow keys follow. */
export function flattenTree(flow: Flow): TreeEntry[] {
  const out: TreeEntry[] = [];
  const visit = (seq: Sequence, level: number, parentId: string | null): void => {
    for (const node of seq) {
      out.push({ id: node.id, kind: 'node', level, parentId });
      if (node.kind === 'stage') {
        for (const step of node.steps) out.push({ id: step.id, kind: 'step', level: level + 1, parentId: node.id });
      } else if (node.kind === 'decision') {
        for (const branch of node.branches) {
          out.push({ id: branch.id, kind: 'branch', level: level + 1, parentId: node.id });
          visit(branch.sequence, level + 2, branch.id);
        }
      }
    }
  };
  visit(flow.nodes, 1, null);
  return out;
}

export type NavigationKey = 'next' | 'previous' | 'parent' | 'firstChild' | 'first' | 'last';

/** The id selection moves to for a navigation key, or `null` to stay put. */
export function navigate(entries: readonly TreeEntry[], currentId: string | null, key: NavigationKey): string | null {
  if (entries.length === 0) return null;
  const index = currentId === null ? -1 : entries.findIndex((e) => e.id === currentId);
  const current = entries[index];
  switch (key) {
    case 'first':
      return entries[0]?.id ?? null;
    case 'last':
      return entries[entries.length - 1]?.id ?? null;
    case 'next':
      return index === -1 ? (entries[0]?.id ?? null) : (entries[index + 1]?.id ?? null);
    case 'previous':
      return index === -1 ? (entries[entries.length - 1]?.id ?? null) : (entries[index - 1]?.id ?? null);
    case 'parent':
      return current?.parentId ?? null;
    case 'firstChild': {
      const next = entries[index + 1];
      return current && next?.parentId === current.id ? next.id : null;
    }
  }
}

/** Where selection should go after `removedId` disappears: the next surviving item, else the previous. */
export function selectionAfterRemoval(before: Flow, after: Flow, removedId: string): string | null {
  const entries = flattenTree(before);
  const index = entries.findIndex((e) => e.id === removedId);
  if (index === -1) return null;
  for (const entry of entries.slice(index + 1)) if (locate(after, entry.id)) return entry.id;
  for (const entry of entries.slice(0, index).reverse()) if (locate(after, entry.id)) return entry.id;
  return null;
}

/**
 * Where a node of `kind` added by click (palette or keyboard) should go:
 * right after the selected item, or at the end of the flow.
 * Returns `null` when no valid place exists (e.g. a second End in a path).
 */
export function nodeInsertionPoint(flow: Flow, selectedId: string | null, kind: NodeKind): NodePath | null {
  const loc = selectedId ? locate(flow, selectedId) : null;
  let at: NodePath;
  if (loc?.kind === 'node') at = childPath(sequenceOf(loc.path), indexOf(loc.path) + 1);
  else if (loc?.kind === 'step') at = childPath(sequenceOf(loc.path.stage), indexOf(loc.path.stage) + 1);
  else if (loc?.kind === 'branch') {
    const seqPath = [...loc.decisionPath, loc.index];
    at = childPath(seqPath, loc.branch.sequence.length);
  } else at = [flow.nodes.length];

  const seq = getSequence(flow, sequenceOf(at));
  if (kind === 'end') {
    if (isTerminated(seq)) return null;
    at = childPath(sequenceOf(at), seq.length);
  } else if (isTerminated(seq) && indexOf(at) === seq.length) {
    at = childPath(sequenceOf(at), seq.length - 1);
  }
  return canInsertNode(flow, at, kind).ok ? at : null;
}

export type StepInsertion =
  | { readonly type: 'step'; readonly at: StepPath }
  | { readonly type: 'newStage'; readonly at: NodePath };

/** Where a step added by click should go: after the selected step, into the selected stage, or into a new stage. */
export function stepInsertionPoint(flow: Flow, selectedId: string | null): StepInsertion | null {
  const loc = selectedId ? locate(flow, selectedId) : null;
  if (loc?.kind === 'step') return { type: 'step', at: { stage: loc.path.stage, index: loc.path.index + 1 } };
  if (loc?.kind === 'node' && loc.node.kind === 'stage') {
    return { type: 'step', at: { stage: loc.path, index: loc.node.steps.length } };
  }
  const at = nodeInsertionPoint(flow, selectedId, 'stage');
  return at ? { type: 'newStage', at } : null;
}
