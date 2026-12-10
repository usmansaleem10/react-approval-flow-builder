/**
 * Ready-made example flows. Each call returns a fresh flow with new ids.
 */
import {
  createApprovalStep,
  createBranch,
  createDecision,
  createEnd,
  createFlow,
  createNotificationStep,
  createStage,
  createTaskStep,
} from './factories.js';
import type { Flow } from './types.js';

/**
 * Purchase orders routed by amount:
 * below 5,000 the line manager approves; 5,000 to 20,000 adds finance;
 * 20,000 and above adds the CFO. Budget is reserved and the requester notified.
 */
export function createPurchaseOrderFlow(): Flow {
  const manager = () =>
    createApprovalStep({
      caption: 'Line manager approval',
      approver: { kind: 'reporting_line', refs: ['direct_manager'] },
      editableFields: ['quantity', 'unit_price'],
      slaMinutes: 480,
    });
  const finance = () =>
    createApprovalStep({
      caption: 'Finance review',
      approver: { kind: 'department_role', refs: ['finance:controller'] },
      editableFields: ['cost_center', 'gl_account'],
      slaMinutes: 1440,
    });
  const notifyRequester = () =>
    createNotificationStep({ caption: 'Notify requester', channel: 'email', to: ['requester'] });

  return createFlow({
    name: 'Purchase order by amount',
    documentType: 'purchase_order',
    nodes: [
      createStage({
        title: 'Intake',
        steps: [createTaskStep({ caption: 'Reserve budget', action: 'reserve_budget' })],
      }),
      createDecision({
        title: 'Order amount',
        branches: [
          createBranch({
            label: 'Small orders',
            condition: { field: 'amount', op: 'between', value: { min: 0, max: 5000 } },
            sequence: [createStage({ title: 'Manager sign-off', steps: [manager(), notifyRequester()] })],
          }),
          createBranch({
            label: 'Medium orders',
            condition: { field: 'amount', op: 'between', value: { min: 5000, max: 20000 } },
            sequence: [createStage({ title: 'Manager and finance', steps: [manager(), finance()] })],
          }),
          createBranch({
            label: 'Large orders',
            condition: null,
            sequence: [
              createStage({ title: 'Manager and finance', steps: [manager(), finance()] }),
              createStage({
                title: 'Executive approval',
                steps: [
                  createApprovalStep({
                    caption: 'CFO approval',
                    approver: { kind: 'role', refs: ['cfo'] },
                    slaMinutes: 2880,
                    allowIncrease: true,
                  }),
                  createNotificationStep({
                    caption: 'Notify procurement',
                    channel: 'in_app',
                    to: ['procurement_team'],
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
      createStage({
        title: 'Release',
        steps: [createNotificationStep({ caption: 'Send PO to supplier', channel: 'email', to: ['supplier'] })],
      }),
    ],
  });
}

/** Leave requests: the reporting line approves first, then HR records the leave. */
export function createLeaveRequestFlow(): Flow {
  return createFlow({
    name: 'Leave request',
    documentType: 'leave_request',
    nodes: [
      createStage({
        title: 'Manager',
        steps: [
          createApprovalStep({
            caption: 'Reporting line approval',
            approver: { kind: 'reporting_line', refs: ['direct_manager'] },
            editableFields: ['start_date', 'end_date'],
            slaMinutes: 1440,
          }),
        ],
      }),
      createStage({
        title: 'HR',
        steps: [
          createApprovalStep({
            caption: 'HR confirmation',
            approver: { kind: 'department_role', refs: ['hr:officer'] },
            slaMinutes: 2880,
          }),
          createNotificationStep({ caption: 'Notify employee', channel: 'in_app', to: ['requester'] }),
        ],
      }),
      createEnd(),
    ],
  });
}

export function createEmptyFlow(): Flow {
  return createFlow({ name: 'New approval flow', documentType: 'purchase_request', nodes: [] });
}
