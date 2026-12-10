import type {
  ApproverKind,
  NodeKind,
  NotificationChannel,
  ValidationIssue,
} from '@usmansaleem10/approval-flow-core';

import { type DropRejection, dropRejectionMessages } from '../dnd/resolveDrop.js';

/**
 * Every user-facing string in the builder. Pass a partial object to
 * `<FlowBuilder labels={...}>` to translate or reword; missing keys use English.
 */
export interface FlowBuilderLabels {
  // Regions
  builder: string;
  palette: string;
  paletteNodes: string;
  paletteSteps: string;
  paletteHint: string;
  canvas: string;
  inspector: string;
  toolbar: string;

  // Node kinds and descriptions
  nodeKind: Record<NodeKind, string>;
  nodeDescription: Record<NodeKind, string>;
  start: string;
  end: string;
  endDescription: string;

  // Toolbar
  flowName: string;
  undo: string;
  redo: string;
  zoomIn: string;
  zoomOut: string;
  zoomLevel: (percent: number) => string;
  fitToScreen: string;
  validate: string;
  issues: (count: number) => string;
  noIssues: string;
  exportJson: string;
  exportBands: string;
  importJson: string;

  // Canvas
  insertHere: string;
  addStep: string;
  addBranch: string;
  stepCount: (count: number) => string;
  moreActions: (name: string) => string;
  dragHandle: (name: string) => string;
  duplicate: string;
  moveUp: string;
  moveDown: string;
  moveLeft: string;
  moveRight: string;
  remove: string;
  makeDefault: string;
  dropHere: string;
  cannotDropHere: string;
  emptyStage: string;
  emptyBranch: string;
  untitled: string;

  // Inspector
  inspectorEmpty: string;
  inspectorEmptyHint: string;
  title: string;
  caption: string;
  label: string;
  approverKind: string;
  approverKindName: Record<ApproverKind, string>;
  approverRefs: string;
  approverRefsHint: Record<ApproverKind, string>;
  minApprovals: string;
  slaHours: string;
  slaHint: string;
  editableFields: string;
  allowIncrease: string;
  allowIncreaseHint: string;
  channel: string;
  channelName: Record<NotificationChannel, string>;
  recipients: string;
  action: string;
  documentType: string;
  condition: string;
  defaultBranch: string;
  defaultBranchHint: string;
  field: string;
  operator: string;
  operatorName: Record<'between' | 'gte' | 'lt' | 'eq' | 'in', string>;
  amountFrom: string;
  amountTo: string;
  value: string;
  values: string;
  branches: string;
  addTag: string;
  removeTag: (tag: string) => string;
  issueCount: (count: number) => string;

  // Dialogs
  close: string;
  copy: string;
  copied: string;
  download: string;
  import: string;
  cancel: string;
  importHint: string;
  importFile: string;
  importInvalid: string;
  exportJsonDescription: string;
  exportBandsDescription: string;
  bandsUnsupported: string;
  bandsSkipped: (count: number) => string;
  showInFlow: string;
  pathAlreadyEnds: string;

  // Announcements
  announceSelected: (name: string) => string;
  announceRemoved: (name: string) => string;
  announceUndo: string;
  announceRedo: string;
  announcePickUp: (name: string) => string;
  announceOver: (name: string, target: string) => string;
  announceDrop: (name: string, target: string) => string;
  announceCancel: (name: string) => string;
  announceNotAllowed: (reason: string) => string;
  dragInstructions: string;
  /** Why a drop is not allowed, by reason. */
  dropRejected: Record<DropRejection, string>;

  /** Rewrites a validation message, e.g. to translate by `issue.code`. */
  issueMessage: (issue: ValidationIssue) => string;
}

export const defaultLabels: FlowBuilderLabels = {
  builder: 'Approval flow builder',
  palette: 'Building blocks',
  paletteNodes: 'Flow',
  paletteSteps: 'Steps',
  paletteHint: 'Drag onto the canvas, or click to add after the selection.',
  canvas: 'Approval flow',
  inspector: 'Inspector',
  toolbar: 'Flow actions',

  nodeKind: { stage: 'Stage', decision: 'Decision', end: 'End' },
  nodeDescription: {
    stage: 'A group of steps that run in order',
    decision: 'Route by amount, department or priority',
    end: 'Finish this path early',
  },
  start: 'Start',
  end: 'End',
  endDescription: 'The request is finalised here.',

  flowName: 'Flow name',
  undo: 'Undo',
  redo: 'Redo',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  zoomLevel: (p) => `Zoom ${p}%`,
  fitToScreen: 'Fit to screen',
  validate: 'Validate',
  issues: (n) => (n === 1 ? '1 issue' : `${n} issues`),
  noIssues: 'No issues. This flow is ready to use.',
  exportJson: 'Export JSON',
  exportBands: 'Export bands',
  importJson: 'Import JSON',

  insertHere: 'Insert here',
  addStep: 'Add step',
  addBranch: 'Add branch',
  stepCount: (n) => (n === 1 ? '1 step' : `${n} steps`),
  moreActions: (name) => `More actions for ${name}`,
  dragHandle: (name) => `Drag ${name}`,
  duplicate: 'Duplicate',
  moveUp: 'Move up',
  moveDown: 'Move down',
  moveLeft: 'Move left',
  moveRight: 'Move right',
  remove: 'Delete',
  makeDefault: 'Make "Otherwise" branch',
  dropHere: 'Drop here',
  cannotDropHere: 'Cannot drop here',
  emptyStage: 'Drop a step here',
  emptyBranch: 'No steps: continues below',
  untitled: 'Untitled',

  inspectorEmpty: 'Nothing selected',
  inspectorEmptyHint: 'Select a stage, step, decision or branch to edit it. Use the arrow keys to move through the flow.',
  title: 'Title',
  caption: 'Caption',
  label: 'Label',
  approverKind: 'Approver',
  approverKindName: {
    role: 'Role',
    department_role: 'Department role',
    user_list: 'Specific users',
    reporting_line: 'Reporting line',
    authority_band: 'Authority band',
  },
  approverRefs: 'Approvers',
  approverRefsHint: {
    role: 'Role keys, e.g. cfo',
    department_role: 'department:role, e.g. finance:controller',
    user_list: 'User ids or emails',
    reporting_line: 'Levels, e.g. direct_manager',
    authority_band: 'Band codes, e.g. B3',
  },
  minApprovals: 'Minimum approvals',
  slaHours: 'Response time (hours)',
  slaHint: 'Escalates when no decision is made in time.',
  editableFields: 'Editable fields',
  allowIncrease: 'Allow amount increases',
  allowIncreaseHint: 'Approvers can always lower amounts.',
  channel: 'Channel',
  channelName: { email: 'Email', sms: 'SMS', in_app: 'In-app' },
  recipients: 'Recipients',
  action: 'Action',
  documentType: 'Document type',
  condition: 'Condition',
  defaultBranch: '"Otherwise" branch',
  defaultBranchHint: 'Takes every request no other branch matches.',
  field: 'Field',
  operator: 'Operator',
  operatorName: {
    between: 'is between',
    gte: 'is at least',
    lt: 'is below',
    eq: 'equals',
    in: 'is one of',
  },
  amountFrom: 'From (inclusive)',
  amountTo: 'To (exclusive)',
  value: 'Value',
  values: 'Values',
  branches: 'Branches',
  addTag: 'Type and press Enter',
  removeTag: (tag) => `Remove ${tag}`,
  issueCount: (n) => (n === 1 ? '1 issue' : `${n} issues`),

  close: 'Close',
  copy: 'Copy',
  copied: 'Copied',
  download: 'Download',
  import: 'Import',
  cancel: 'Cancel',
  importHint: 'Paste a flow exported from this builder, or choose a .json file.',
  importFile: 'Choose file',
  importInvalid: 'This is not a valid flow:',
  exportJsonDescription: 'The complete flow definition. Store it, version it, or send it to your workflow engine.',
  exportBandsDescription: 'The flow as amount bands, for approval engines that run a flat list of bands with ordered approval steps.',
  bandsUnsupported: 'This flow cannot be expressed as amount bands:',
  bandsSkipped: (n) =>
    n === 1
      ? '1 notification or task step has no band equivalent and was left out.'
      : `${n} notification or task steps have no band equivalent and were left out.`,

  showInFlow: 'Show in flow',
  pathAlreadyEnds: 'This path already ends. Select another path first.',

  announceSelected: (name) => `${name} selected`,
  announceRemoved: (name) => `${name} deleted. Press Control+Z to undo.`,
  announceUndo: 'Undone',
  announceRedo: 'Redone',
  announcePickUp: (name) => `Picked up ${name}.`,
  announceOver: (name, target) => `${name} is over ${target}.`,
  announceDrop: (name, target) => `${name} was dropped ${target}.`,
  announceCancel: (name) => `Dragging was cancelled. ${name} was dropped back.`,
  announceNotAllowed: (reason) => `Not allowed here. ${reason}`,
  dragInstructions:
    'To pick up an item, press Space. While dragging, use the arrow keys to move it to a connector or stage, then press Space again to drop it, or Escape to cancel.',

  dropRejected: dropRejectionMessages,

  issueMessage: (issue) => issue.message,
};

export function mergeLabels(labels: Partial<FlowBuilderLabels> | undefined): FlowBuilderLabels {
  return labels ? { ...defaultLabels, ...labels } : defaultLabels;
}
