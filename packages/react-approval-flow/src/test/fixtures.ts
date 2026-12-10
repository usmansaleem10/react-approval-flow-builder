import type { ApprovalStep, Flow } from '@usmansaleem10/approval-flow-core';

const approval = (id: string, caption: string, init: Partial<ApprovalStep> = {}): ApprovalStep => ({
  kind: 'approval',
  id,
  caption,
  approver: { kind: 'role', refs: ['manager'] },
  minApprovals: 1,
  slaMinutes: 240,
  editableFields: [],
  allowIncrease: false,
  ...init,
});

/** Intake → Amount { Small: [Manager], Otherwise: [Finance] } → Release */
export function testFlow(): Flow {
  return {
    id: 'flow',
    name: 'Test flow',
    documentType: 'purchase_order',
    nodes: [
      { kind: 'stage', id: 'intake', title: 'Intake', steps: [approval('intake.a', 'Budget owner')] },
      {
        kind: 'decision',
        id: 'amount',
        title: 'Amount',
        branches: [
          {
            id: 'small',
            label: 'Small',
            condition: { field: 'amount', op: 'between', value: { min: 0, max: 5000 } },
            sequence: [{ kind: 'stage', id: 'mgr', title: 'Manager', steps: [approval('mgr.a', 'Manager approval')] }],
          },
          {
            id: 'large',
            label: 'Large',
            condition: null,
            sequence: [{ kind: 'stage', id: 'fin', title: 'Finance', steps: [approval('fin.a', 'Finance approval')] }],
          },
        ],
      },
      {
        kind: 'stage',
        id: 'release',
        title: 'Release',
        steps: [
          { kind: 'notification', id: 'release.n', caption: 'Notify supplier', channel: 'email', to: ['supplier'] },
        ],
      },
    ],
  };
}
