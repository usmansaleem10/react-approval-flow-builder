import {
  type Branch,
  type Flow,
  type FlowNode,
  type NodePath,
  type Step,
  type StepPath,
  FlowOperationError,
  addBranch,
  cloneNodeWithNewIds,
  cloneStepWithNewId,
  createBranch,
  createStage,
  getSequence,
  indexOf,
  insertNode,
  insertStep,
  locate,
  moveBranch,
  moveNode,
  moveStep,
  removeById,
  sequenceOf,
  setDefaultBranch,
  updateBranch,
  updateFlowMeta,
  updateNode,
  updateStep,
  walkNodes,
} from '@usmansaleem10/approval-flow-core';

import { type History, createHistory, push, redo, undo } from './history.js';
import { selectionAfterRemoval } from './treeOrder.js';

export interface EditorState {
  readonly history: History<Flow>;
  readonly selectedId: string | null;
}

export type EditorAction =
  | { readonly type: 'insertNode'; readonly at: NodePath; readonly node: FlowNode }
  | { readonly type: 'insertStep'; readonly at: StepPath; readonly step: Step }
  | { readonly type: 'insertStageWithStep'; readonly at: NodePath; readonly step: Step; readonly title?: string }
  | { readonly type: 'moveNode'; readonly id: string; readonly to: NodePath }
  | { readonly type: 'moveStep'; readonly id: string; readonly to: StepPath }
  | { readonly type: 'moveBranch'; readonly id: string; readonly to: number }
  | { readonly type: 'nudge'; readonly id: string; readonly direction: -1 | 1 }
  | { readonly type: 'remove'; readonly id: string }
  | { readonly type: 'duplicate'; readonly id: string }
  | { readonly type: 'addBranch'; readonly decisionId: string }
  | { readonly type: 'setDefaultBranch'; readonly id: string }
  | {
      readonly type: 'updateNode';
      readonly id: string;
      readonly updater: (node: FlowNode) => FlowNode;
      readonly field?: string;
    }
  | {
      readonly type: 'updateStep';
      readonly id: string;
      readonly updater: (step: Step) => Step;
      readonly field?: string;
    }
  | {
      readonly type: 'updateBranch';
      readonly id: string;
      readonly updater: (branch: Branch) => Branch;
      readonly field?: string;
    }
  | {
      readonly type: 'updateMeta';
      readonly patch: Partial<Pick<Flow, 'name' | 'documentType'>>;
      readonly field?: string;
    }
  | { readonly type: 'replaceFlow'; readonly flow: Flow }
  | { readonly type: 'undo' }
  | { readonly type: 'redo' }
  | { readonly type: 'select'; readonly id: string | null };

export function createEditorState(flow: Flow): EditorState {
  return { history: createHistory(flow), selectedId: null };
}

/**
 * The editor reducer: every change goes through a pure model operation and
 * lands in the undo history. Invalid operations (stale paths, illegal moves)
 * leave the state unchanged instead of throwing.
 */
export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  try {
    return reduce(state, action);
  } catch (error) {
    if (error instanceof FlowOperationError) return state;
    throw error;
  }
}

function commit(
  state: EditorState,
  flow: Flow,
  selectedId: string | null = state.selectedId,
  coalesceKey?: string,
): EditorState {
  const history = push(state.history, flow, { coalesceKey });
  if (history === state.history && selectedId === state.selectedId) return state;
  return { history, selectedId };
}

function reduce(state: EditorState, action: EditorAction): EditorState {
  const flow = state.history.present;
  switch (action.type) {
    case 'select':
      return action.id === state.selectedId ? state : { ...state, selectedId: action.id };
    case 'undo': {
      const history = undo(state.history);
      return history === state.history
        ? state
        : { history, selectedId: keepSelection(history.present, state.selectedId) };
    }
    case 'redo': {
      const history = redo(state.history);
      return history === state.history
        ? state
        : { history, selectedId: keepSelection(history.present, state.selectedId) };
    }
    case 'replaceFlow':
      return commit(state, action.flow, null);
    case 'insertNode':
      return commit(state, insertNode(flow, action.at, action.node), action.node.id);
    case 'insertStep':
      return commit(state, insertStep(flow, action.at, action.step), action.step.id);
    case 'insertStageWithStep': {
      const stage = createStage({ title: action.title ?? 'New stage', steps: [action.step] });
      return commit(state, insertNode(flow, action.at, stage), action.step.id);
    }
    case 'moveNode': {
      const loc = locate(flow, action.id);
      if (loc?.kind !== 'node') return state;
      return commit(state, moveNode(flow, loc.path, action.to), action.id);
    }
    case 'moveStep': {
      const loc = locate(flow, action.id);
      if (loc?.kind !== 'step') return state;
      return commit(state, moveStep(flow, loc.path, action.to), action.id);
    }
    case 'moveBranch': {
      const loc = locate(flow, action.id);
      if (loc?.kind !== 'branch') return state;
      return commit(state, moveBranch(flow, loc.decisionPath, loc.index, action.to), action.id);
    }
    case 'nudge':
      return commit(state, nudge(flow, action.id, action.direction), action.id);
    case 'remove': {
      const next = removeById(flow, action.id);
      const selectedId =
        state.selectedId === action.id || (state.selectedId && !locate(next, state.selectedId))
          ? selectionAfterRemoval(flow, next, action.id)
          : state.selectedId;
      return commit(state, next, selectedId);
    }
    case 'duplicate':
      return duplicate(state, action.id);
    case 'addBranch': {
      const loc = locate(flow, action.decisionId);
      if (loc?.kind !== 'node' || loc.node.kind !== 'decision') return state;
      const branch = createBranch({
        label: `Branch ${loc.node.branches.length + 1}`,
        condition: { field: 'amount', op: 'gte', value: 0 },
      });
      return commit(state, addBranch(flow, loc.path, branch), branch.id);
    }
    case 'setDefaultBranch':
      return commit(state, setDefaultBranch(flow, action.id, { field: 'amount', op: 'gte', value: 0 }));
    case 'updateNode':
      return commit(state, updateNode(flow, action.id, action.updater), state.selectedId, key(action.id, action.field));
    case 'updateStep':
      return commit(state, updateStep(flow, action.id, action.updater), state.selectedId, key(action.id, action.field));
    case 'updateBranch':
      return commit(
        state,
        updateBranch(flow, action.id, action.updater),
        state.selectedId,
        key(action.id, action.field),
      );
    case 'updateMeta':
      return commit(state, updateFlowMeta(flow, action.patch), state.selectedId, key(flow.id, action.field));
  }
}

const key = (id: string, field: string | undefined): string | undefined => (field ? `${id}:${field}` : undefined);

function keepSelection(flow: Flow, id: string | null): string | null {
  return id && locate(flow, id) ? id : null;
}

/** Moves an item one position up/down (or left/right for branches). Steps hop into the neighbouring stage at the edges. */
export function nudge(flow: Flow, id: string, direction: -1 | 1): Flow {
  const loc = locate(flow, id);
  if (!loc) return flow;
  switch (loc.kind) {
    case 'node': {
      const index = indexOf(loc.path);
      const length = getSequence(flow, sequenceOf(loc.path)).length;
      const target = direction === -1 ? index - 1 : index + 2;
      if (target < 0 || target > length) return flow;
      return moveNode(flow, loc.path, [...sequenceOf(loc.path), target]);
    }
    case 'branch': {
      const target = direction === -1 ? loc.index - 1 : loc.index + 2;
      if (target < 0 || target > loc.decision.branches.length) return flow;
      return moveBranch(flow, loc.decisionPath, loc.index, target);
    }
    case 'step': {
      const { stage, index } = loc.path;
      const count = loc.stage.steps.length;
      if (direction === -1 && index > 0) return moveStep(flow, loc.path, { stage, index: index - 1 });
      if (direction === 1 && index < count - 1) return moveStep(flow, loc.path, { stage, index: index + 2 });
      // At the edge: hop into the previous/next stage in reading order.
      const stages = [...walkNodes(flow.nodes)].filter((v) => v.node.kind === 'stage');
      const neighbour = stages[stages.findIndex((v) => v.node.id === loc.stage.id) + direction];
      if (neighbour?.node.kind !== 'stage') return flow;
      return moveStep(flow, loc.path, {
        stage: neighbour.path,
        index: direction === 1 ? 0 : neighbour.node.steps.length,
      });
    }
  }
}

function duplicate(state: EditorState, id: string): EditorState {
  const flow = state.history.present;
  const loc = locate(flow, id);
  if (!loc) return state;
  if (loc.kind === 'node') {
    if (loc.node.kind === 'end') return state;
    const copy = cloneNodeWithNewIds(loc.node);
    return commit(state, insertNode(flow, [...sequenceOf(loc.path), indexOf(loc.path) + 1], copy), copy.id);
  }
  if (loc.kind === 'step') {
    const copy = cloneStepWithNewId(loc.step);
    return commit(state, insertStep(flow, { stage: loc.path.stage, index: loc.path.index + 1 }, copy), copy.id);
  }
  return state;
}
