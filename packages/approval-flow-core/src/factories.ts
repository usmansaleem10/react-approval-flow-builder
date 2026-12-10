import type {
  ApprovalStep,
  Branch,
  Condition,
  DecisionNode,
  EndNode,
  Flow,
  FlowNode,
  NodeKind,
  NotificationStep,
  StageNode,
  Step,
  BuiltInStepKind,
  CustomStep,
  JsonValue,
  TaskStep,
} from './types.js';

/** Collision-free ids without a dependency. Swappable in tests via `vi.spyOn(crypto, 'randomUUID')`. */
export function createId(): string {
  return crypto.randomUUID();
}

export const DEFAULT_SLA_MINUTES = 240;

export function createFlow(init: Partial<Omit<Flow, 'id'>> = {}): Flow {
  return {
    id: createId(),
    name: init.name ?? 'Untitled flow',
    documentType: init.documentType ?? 'purchase_request',
    nodes: init.nodes ?? [],
  };
}

export function createStage(init: Partial<Omit<StageNode, 'kind' | 'id'>> = {}): StageNode {
  return { kind: 'stage', id: createId(), title: init.title ?? 'New stage', steps: init.steps ?? [] };
}

export function createBranch(init: Partial<Omit<Branch, 'id'>> = {}): Branch {
  return {
    id: createId(),
    label: init.label ?? 'Branch',
    condition: init.condition === undefined ? null : init.condition,
    sequence: init.sequence ?? [],
  };
}

/** A new decision always starts valid: one conditional branch plus the default branch. */
export function createDecision(
  init: Partial<Omit<DecisionNode, 'kind' | 'id'>> = {},
): DecisionNode {
  const firstCondition: Condition = { field: 'amount', op: 'lt', value: 5000 };
  return {
    kind: 'decision',
    id: createId(),
    title: init.title ?? 'Decision',
    branches: init.branches ?? [
      createBranch({ label: 'Below 5,000', condition: firstCondition }),
      createBranch({ label: 'Otherwise', condition: null }),
    ],
  };
}

export function createEnd(): EndNode {
  return { kind: 'end', id: createId() };
}

export function createApprovalStep(
  init: Partial<Omit<ApprovalStep, 'kind' | 'id'>> = {},
): ApprovalStep {
  return {
    kind: 'approval',
    id: createId(),
    caption: init.caption ?? 'Approval',
    approver: init.approver ?? { kind: 'role', refs: [] },
    minApprovals: init.minApprovals ?? 1,
    slaMinutes: init.slaMinutes ?? DEFAULT_SLA_MINUTES,
    editableFields: init.editableFields ?? [],
    allowIncrease: init.allowIncrease ?? false,
  };
}

export function createNotificationStep(
  init: Partial<Omit<NotificationStep, 'kind' | 'id'>> = {},
): NotificationStep {
  return {
    kind: 'notification',
    id: createId(),
    caption: init.caption ?? 'Notify',
    channel: init.channel ?? 'email',
    to: init.to ?? ['requester'],
  };
}

export function createTaskStep(init: Partial<Omit<TaskStep, 'kind' | 'id'>> = {}): TaskStep {
  return {
    kind: 'task',
    id: createId(),
    caption: init.caption ?? 'Background task',
    action: init.action ?? 'reserve_budget',
  };
}

export function createNode(kind: NodeKind): FlowNode {
  switch (kind) {
    case 'stage':
      return createStage();
    case 'decision':
      return createDecision();
    case 'end':
      return createEnd();
  }
}

export function createCustomStep(
  type: string,
  init: { caption?: string; data?: { readonly [key: string]: JsonValue } } = {},
): CustomStep {
  return { kind: 'custom', id: createId(), type, caption: init.caption ?? type, data: init.data ?? {} };
}

export function createStep(kind: BuiltInStepKind): Step {
  switch (kind) {
    case 'approval':
      return createApprovalStep();
    case 'notification':
      return createNotificationStep();
    case 'task':
      return createTaskStep();
  }
}

/** Deep copy with fresh ids everywhere (used by "Duplicate"). */
export function cloneNodeWithNewIds(node: FlowNode): FlowNode {
  switch (node.kind) {
    case 'stage':
      return { ...node, id: createId(), steps: node.steps.map(cloneStepWithNewId) };
    case 'decision':
      return {
        ...node,
        id: createId(),
        branches: node.branches.map((b) => ({
          ...b,
          id: createId(),
          sequence: b.sequence.map(cloneNodeWithNewIds),
        })),
      };
    case 'end':
      return { ...node, id: createId() };
  }
}

export function cloneStepWithNewId(step: Step): Step {
  return { ...step, id: createId() };
}
