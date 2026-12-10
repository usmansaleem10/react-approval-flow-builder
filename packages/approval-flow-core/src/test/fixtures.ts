/* Test fixtures with readable, deterministic ids. Not exported from the package. */
import type {
  ApprovalStep,
  Branch,
  Condition,
  DecisionNode,
  EndNode,
  Flow,
  FlowNode,
  NotificationStep,
  StageNode,
  Step,
  TaskStep,
} from '../types.js';

export const approval = (id: string, init: Partial<ApprovalStep> = {}): ApprovalStep => ({
  kind: 'approval',
  id,
  caption: id,
  approver: { kind: 'role', refs: ['manager'] },
  minApprovals: 1,
  slaMinutes: 240,
  editableFields: [],
  allowIncrease: false,
  ...init,
});

export const notify = (id: string, init: Partial<NotificationStep> = {}): NotificationStep => ({
  kind: 'notification',
  id,
  caption: id,
  channel: 'email',
  to: ['requester'],
  ...init,
});

export const task = (id: string, init: Partial<TaskStep> = {}): TaskStep => ({
  kind: 'task',
  id,
  caption: id,
  action: 'reserve_budget',
  ...init,
});

export const stage = (id: string, steps: Step[] = [approval(`${id}.a`)], title = id): StageNode => ({
  kind: 'stage',
  id,
  title,
  steps,
});

export const branch = (id: string, condition: Condition | null, sequence: FlowNode[] = []): Branch => ({
  id,
  label: id,
  condition,
  sequence,
});

export const decision = (id: string, branches: Branch[]): DecisionNode => ({
  kind: 'decision',
  id,
  title: id,
  branches,
});

export const end = (id: string): EndNode => ({ kind: 'end', id });

export const between = (min: number, max: number): Condition => ({
  field: 'amount',
  op: 'between',
  value: { min, max },
});

export const flowOf = (...nodes: FlowNode[]): Flow => ({
  id: 'flow',
  name: 'Test flow',
  documentType: 'purchase_order',
  nodes,
});

/** Shape: S1 → D1 { B1: [S2], B2 (default): [S3, END1] } → S4 */
export function sampleFlow(): Flow {
  return flowOf(
    stage('S1'),
    decision('D1', [
      branch('B1', between(0, 5000), [stage('S2')]),
      branch('B2', null, [stage('S3'), end('END1')]),
    ]),
    stage('S4', [approval('S4.a'), notify('S4.n')]),
  );
}

/** Ids of nodes in a sequence, for compact assertions. */
export const ids = (nodes: readonly { id: string }[]): string[] => nodes.map((n) => n.id);
