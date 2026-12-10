/**
 * Pure drag-and-drop rules: what a drag item may be dropped on, and what the
 * drop does. Kept free of DOM and dnd-kit types so it is fully unit-tested.
 */
import {
  type Flow,
  type NodeKind,
  type NodePath,
  type StepPath,
  canInsertNode,
  canMoveNode,
  getSequence,
  indexOf,
  isNoopNodeMove,
  isWithin,
  locate,
  pathsEqual,
  sequenceOf,
} from '@usmansaleem10/approval-flow-core';

/** What is being dragged. */
export type DragData =
  | { readonly type: 'palette-node'; readonly kind: NodeKind }
  | { readonly type: 'palette-step'; readonly stepKey: string }
  | { readonly type: 'node'; readonly id: string }
  | { readonly type: 'step'; readonly id: string }
  | { readonly type: 'branch'; readonly id: string };

/** What it is over. */
export type DropData =
  | { readonly type: 'node-slot'; readonly path: NodePath; readonly withinIds: readonly string[] }
  | { readonly type: 'stage'; readonly stageId: string; readonly withinIds: readonly string[] }
  | { readonly type: 'step'; readonly id: string; readonly stageId: string; readonly withinIds: readonly string[] }
  | {
      readonly type: 'branch';
      readonly id: string;
      readonly decisionId: string;
      readonly withinIds: readonly string[];
    };

export type DropPlan =
  | { readonly type: 'insertNode'; readonly at: NodePath; readonly kind: NodeKind }
  | { readonly type: 'insertStep'; readonly at: StepPath; readonly stepKey: string }
  | { readonly type: 'moveNode'; readonly id: string; readonly to: NodePath }
  | { readonly type: 'moveStep'; readonly id: string; readonly to: StepPath }
  | { readonly type: 'moveBranch'; readonly id: string; readonly to: number }
  | { readonly type: 'noop' };

/** Visual hint for where the item will land. */
export type DropIndicator =
  | { readonly type: 'slot'; readonly path: NodePath }
  | { readonly type: 'step-gap'; readonly stageId: string; readonly index: number }
  | { readonly type: 'sorting' };

export type DropRejection =
  | 'STEP_NEEDS_STAGE'
  | 'NODE_NEEDS_CONNECTOR'
  | 'END_NOT_LAST'
  | 'AFTER_END'
  | 'INTO_ITSELF'
  | 'OTHER_DECISION'
  | 'GONE';

export type DropResolution =
  | { readonly ok: true; readonly plan: DropPlan; readonly indicator: DropIndicator | null }
  | { readonly ok: false; readonly reason: DropRejection };

export const dropRejectionMessages: Record<DropRejection, string> = {
  STEP_NEEDS_STAGE: 'Steps go inside a stage.',
  NODE_NEEDS_CONNECTOR: 'Drop stages, decisions and End on a connector.',
  END_NOT_LAST: 'End can only be the last item of a path.',
  AFTER_END: 'Nothing can follow an End.',
  INTO_ITSELF: 'An item cannot be dropped inside itself.',
  OTHER_DECISION: 'Branches can only be reordered within their decision.',
  GONE: 'That item no longer exists.',
};

/** Whether a drop target is even considered for a drag (keyboard dragging only visits compatible targets). */
export function isCompatible(drag: DragData, drop: DropData): boolean {
  switch (drag.type) {
    case 'branch':
      return drop.type === 'branch';
    case 'palette-step':
    case 'step':
      return drop.type === 'stage' || drop.type === 'step';
    case 'palette-node':
    case 'node':
      return drop.type === 'node-slot';
  }
}

/** Targets inside the dragged node itself are ignored (the source stays rendered while dragging). */
export function isInsideDragged(drag: DragData, drop: DropData): boolean {
  if (drag.type !== 'node') return false;
  return (
    drop.withinIds.includes(drag.id) ||
    (drop.type !== 'node-slot' && drop.type !== 'branch' && drop.stageId === drag.id)
  );
}

/**
 * Resolves a drop.
 * @param placement for steps dropped on another stage's step row: before or after that row.
 */
export function resolveDrop(
  flow: Flow,
  drag: DragData,
  drop: DropData,
  placement: 'before' | 'after' = 'before',
): DropResolution {
  switch (drag.type) {
    case 'branch':
      return resolveBranch(flow, drag.id, drop);
    case 'palette-step':
    case 'step':
      return resolveStep(flow, drag, drop, placement);
    case 'palette-node':
    case 'node':
      return resolveNode(flow, drag, drop);
  }
}

function resolveBranch(flow: Flow, id: string, drop: DropData): DropResolution {
  const loc = locate(flow, id);
  if (loc?.kind !== 'branch') return { ok: false, reason: 'GONE' };
  if (drop.type !== 'branch') return { ok: false, reason: 'OTHER_DECISION' };
  if (drop.decisionId !== loc.decision.id) return { ok: false, reason: 'OTHER_DECISION' };
  const over = loc.decision.branches.findIndex((b) => b.id === drop.id);
  if (over === -1 || over === loc.index) return { ok: true, plan: { type: 'noop' }, indicator: null };
  // Sortable semantics: the dragged branch takes the hovered branch's position.
  const to = over > loc.index ? over + 1 : over;
  return { ok: true, plan: { type: 'moveBranch', id, to }, indicator: { type: 'sorting' } };
}

function resolveStep(
  flow: Flow,
  drag: Extract<DragData, { type: 'step' | 'palette-step' }>,
  drop: DropData,
  placement: 'before' | 'after',
): DropResolution {
  if (drop.type === 'node-slot' || drop.type === 'branch') return { ok: false, reason: 'STEP_NEEDS_STAGE' };
  const stage = locate(flow, drop.stageId);
  if (stage?.kind !== 'node' || stage.node.kind !== 'stage') return { ok: false, reason: 'GONE' };
  const steps = stage.node.steps;

  let index = steps.length;
  if (drop.type === 'step') {
    const over = steps.findIndex((s) => s.id === drop.id);
    if (over !== -1) index = placement === 'after' ? over + 1 : over;
  }

  if (drag.type === 'palette-step') {
    return {
      ok: true,
      plan: { type: 'insertStep', at: { stage: stage.path, index }, stepKey: drag.stepKey },
      indicator: { type: 'step-gap', stageId: stage.node.id, index },
    };
  }

  const source = locate(flow, drag.id);
  if (source?.kind !== 'step') return { ok: false, reason: 'GONE' };
  const sameStage = pathsEqual(source.path.stage, stage.path);
  if (sameStage && drop.type === 'step') {
    // Sortable semantics within a stage: take the hovered row's position.
    const over = steps.findIndex((s) => s.id === drop.id);
    if (over === source.path.index || over === -1) return { ok: true, plan: { type: 'noop' }, indicator: null };
    const to = over > source.path.index ? over + 1 : over;
    return {
      ok: true,
      plan: { type: 'moveStep', id: drag.id, to: { stage: stage.path, index: to } },
      indicator: { type: 'sorting' },
    };
  }
  if (sameStage && (index === source.path.index || index === source.path.index + 1)) {
    return { ok: true, plan: { type: 'noop' }, indicator: null };
  }
  return {
    ok: true,
    plan: { type: 'moveStep', id: drag.id, to: { stage: stage.path, index } },
    indicator: { type: 'step-gap', stageId: stage.node.id, index },
  };
}

function resolveNode(
  flow: Flow,
  drag: Extract<DragData, { type: 'node' | 'palette-node' }>,
  drop: DropData,
): DropResolution {
  if (drop.type !== 'node-slot') return { ok: false, reason: 'NODE_NEEDS_CONNECTOR' };
  const to = drop.path;
  let seqLength: number;
  try {
    seqLength = getSequence(flow, sequenceOf(to)).length;
  } catch {
    return { ok: false, reason: 'GONE' };
  }

  if (drag.type === 'palette-node') {
    if (canInsertNode(flow, to, drag.kind).ok) {
      return { ok: true, plan: { type: 'insertNode', at: to, kind: drag.kind }, indicator: { type: 'slot', path: to } };
    }
    return { ok: false, reason: drag.kind === 'end' && indexOf(to) !== seqLength ? 'END_NOT_LAST' : 'AFTER_END' };
  }

  const source = locate(flow, drag.id);
  if (source?.kind !== 'node') return { ok: false, reason: 'GONE' };
  if (to.length > source.path.length && isWithin(to, source.path)) return { ok: false, reason: 'INTO_ITSELF' };
  if (isNoopNodeMove(source.path, to)) return { ok: true, plan: { type: 'noop' }, indicator: null };
  if (canMoveNode(flow, source.path, to).ok) {
    return { ok: true, plan: { type: 'moveNode', id: drag.id, to }, indicator: { type: 'slot', path: to } };
  }
  return { ok: false, reason: source.node.kind === 'end' && indexOf(to) !== seqLength ? 'END_NOT_LAST' : 'AFTER_END' };
}
