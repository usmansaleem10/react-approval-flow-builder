import {
  type FormatOptions,
  amountRange,
  analyzeRanges,
  formatRange,
  isEmptyRange,
  rangedBranches,
} from './conditions.js';
import { walkNodes } from './tree.js';
import type { CustomStep, DecisionNode, Flow, ItemKind, Sequence, StageNode, Step } from './types.js';

export type IssueSeverity = 'error' | 'warning';

export type IssueCode =
  | 'FLOW_NAME_REQUIRED'
  | 'FLOW_HAS_NO_APPROVALS'
  | 'DUPLICATE_ID'
  | 'END_NOT_LAST'
  | 'UNREACHABLE_AFTER_DECISION'
  | 'STAGE_EMPTY'
  | 'STAGE_TITLE_REQUIRED'
  | 'DECISION_TOO_FEW_BRANCHES'
  | 'DECISION_NO_DEFAULT'
  | 'DECISION_MULTIPLE_DEFAULTS'
  | 'BRANCH_LABEL_REQUIRED'
  | 'CONDITION_EMPTY_RANGE'
  | 'CONDITION_EMPTY_LIST'
  | 'AMOUNT_RANGES_OVERLAP'
  | 'AMOUNT_RANGES_GAP'
  | 'STEP_CAPTION_REQUIRED'
  | 'APPROVER_REFS_REQUIRED'
  | 'MIN_APPROVALS_INVALID'
  | 'MIN_APPROVALS_EXCEEDS_USERS'
  | 'SLA_REQUIRED'
  | 'NOTIFICATION_RECIPIENTS_REQUIRED'
  | 'TASK_ACTION_REQUIRED'
  | 'CUSTOM_STEP_INVALID';

export interface ValidationIssue {
  /** Stable key, unique per issue. */
  readonly key: string;
  readonly code: IssueCode;
  readonly severity: IssueSeverity;
  /** Id of the node, step or branch the issue is about (`flow.id` for flow-level issues). */
  readonly targetId: string;
  readonly targetKind: ItemKind | 'flow';
  /** Id of the closest node (the step's stage, the branch's decision), for badges. */
  readonly nodeId: string | null;
  readonly message: string;
}

/** Validates a host-defined step kind; returns human-readable problems (empty = valid). */
export type CustomStepValidator = (step: CustomStep) => readonly string[];

export interface ValidateOptions {
  /** Currency and locale used in messages that mention amounts. */
  readonly format?: FormatOptions;
  /** Validators for custom step kinds, keyed by `CustomStep.type`. */
  readonly customSteps?: Readonly<Record<string, CustomStepValidator>>;
}

/**
 * Checks a flow against every structural and business rule and returns all
 * issues found, in visual order. An empty array means the flow is valid.
 */
export function validate(flow: Flow, options: ValidateOptions = {}): ValidationIssue[] {
  const format = options.format ?? {};
  const customSteps = options.customSteps ?? {};
  const issues: ValidationIssue[] = [];
  const push = (issue: Omit<ValidationIssue, 'key'>): void => {
    issues.push({ ...issue, key: `${issue.code}:${issue.targetId}:${String(issues.length)}` });
  };

  if (!flow.name.trim()) {
    push({
      code: 'FLOW_NAME_REQUIRED',
      severity: 'warning',
      targetId: flow.id,
      targetKind: 'flow',
      nodeId: null,
      message: 'Give the flow a name.',
    });
  }

  checkDuplicateIds(flow, push);
  checkSequence(flow.nodes, push);

  let approvals = 0;
  for (const { node } of walkNodes(flow.nodes)) {
    if (node.kind === 'stage') {
      checkStage(node, push, customSteps);
      approvals += node.steps.filter((s) => s.kind === 'approval').length;
    } else if (node.kind === 'decision') {
      checkDecision(node, push, format);
      for (const branch of node.branches) checkSequence(branch.sequence, push);
    }
  }

  if (approvals === 0 && flow.nodes.length > 0) {
    push({
      code: 'FLOW_HAS_NO_APPROVALS',
      severity: 'warning',
      targetId: flow.id,
      targetKind: 'flow',
      nodeId: null,
      message: 'This flow has no approval steps, so every request is approved automatically.',
    });
  }
  return issues;
}

type Push = (issue: Omit<ValidationIssue, 'key'>) => void;

function checkDuplicateIds(flow: Flow, push: Push): void {
  const seen = new Set<string>();
  const visit = (id: string, kind: ItemKind, nodeId: string): void => {
    if (seen.has(id)) {
      push({
        code: 'DUPLICATE_ID',
        severity: 'error',
        targetId: id,
        targetKind: kind,
        nodeId,
        message: `The id "${id}" is used more than once.`,
      });
    }
    seen.add(id);
  };
  for (const { node } of walkNodes(flow.nodes)) {
    visit(node.id, 'node', node.id);
    if (node.kind === 'stage') node.steps.forEach((s) => visit(s.id, 'step', node.id));
    if (node.kind === 'decision') node.branches.forEach((b) => visit(b.id, 'branch', node.id));
  }
}

function checkSequence(seq: Sequence, push: Push): void {
  seq.forEach((node, index) => {
    if (node.kind === 'end' && index !== seq.length - 1) {
      push({
        code: 'END_NOT_LAST',
        severity: 'error',
        targetId: node.id,
        targetKind: 'node',
        nodeId: node.id,
        message: 'End must be the last node of its path; the nodes after it never run.',
      });
    }
    if (node.kind === 'decision' && index < seq.length - 1 && node.branches.length > 0) {
      const allEnd = node.branches.every((b) => b.sequence[b.sequence.length - 1]?.kind === 'end');
      if (allEnd) {
        push({
          code: 'UNREACHABLE_AFTER_DECISION',
          severity: 'warning',
          targetId: node.id,
          targetKind: 'node',
          nodeId: node.id,
          message: `Every branch of "${node.title}" ends, so the nodes below it never run.`,
        });
      }
    }
  });
}

function checkStage(
  stage: StageNode,
  push: Push,
  customSteps: Readonly<Record<string, CustomStepValidator>>,
): void {
  const base = { targetId: stage.id, targetKind: 'node', nodeId: stage.id } as const;
  if (!stage.title.trim()) {
    push({ ...base, code: 'STAGE_TITLE_REQUIRED', severity: 'warning', message: 'Give the stage a title.' });
  }
  if (stage.steps.length === 0) {
    push({
      ...base,
      code: 'STAGE_EMPTY',
      severity: 'error',
      message: `Stage "${stage.title || 'Untitled'}" has no steps. Add a step or remove the stage.`,
    });
  }
  for (const step of stage.steps) checkStep(step, stage, push, customSteps);
}

function checkStep(
  step: Step,
  stage: StageNode,
  push: Push,
  customSteps: Readonly<Record<string, CustomStepValidator>>,
): void {
  const base = { targetId: step.id, targetKind: 'step', nodeId: stage.id } as const;
  const name = step.caption.trim() || 'Untitled step';
  if (!step.caption.trim()) {
    push({ ...base, code: 'STEP_CAPTION_REQUIRED', severity: 'error', message: 'Give the step a caption.' });
  }
  switch (step.kind) {
    case 'approval': {
      const refs = step.approver.refs.length;
      if (refs === 0) {
        push({
          ...base,
          code: 'APPROVER_REFS_REQUIRED',
          severity: 'error',
          message: `"${name}" needs at least one approver.`,
        });
      }
      if (!Number.isInteger(step.minApprovals) || step.minApprovals < 1) {
        push({
          ...base,
          code: 'MIN_APPROVALS_INVALID',
          severity: 'error',
          message: `"${name}": minimum approvals must be a whole number of at least 1.`,
        });
      } else if (step.approver.kind === 'user_list' && refs > 0 && step.minApprovals > refs) {
        push({
          ...base,
          code: 'MIN_APPROVALS_EXCEEDS_USERS',
          severity: 'error',
          message: `"${name}" requires ${step.minApprovals} approvals but lists only ${refs} ${refs === 1 ? 'user' : 'users'}.`,
        });
      }
      if (!Number.isFinite(step.slaMinutes) || step.slaMinutes <= 0) {
        push({
          ...base,
          code: 'SLA_REQUIRED',
          severity: 'error',
          message: `"${name}" needs a response time (SLA) greater than zero.`,
        });
      }
      break;
    }
    case 'notification':
      if (step.to.length === 0) {
        push({
          ...base,
          code: 'NOTIFICATION_RECIPIENTS_REQUIRED',
          severity: 'error',
          message: `"${name}" has no recipients.`,
        });
      }
      break;
    case 'task':
      if (!step.action.trim()) {
        push({ ...base, code: 'TASK_ACTION_REQUIRED', severity: 'error', message: `"${name}" has no action.` });
      }
      break;
    case 'custom':
      for (const message of customSteps[step.type]?.(step) ?? []) {
        push({ ...base, code: 'CUSTOM_STEP_INVALID', severity: 'error', message });
      }
      break;
  }
}

function checkDecision(decision: DecisionNode, push: Push, format: FormatOptions): void {
  const base = { targetId: decision.id, targetKind: 'node', nodeId: decision.id } as const;
  const title = decision.title || 'Decision';
  if (decision.branches.length < 2) {
    push({
      ...base,
      code: 'DECISION_TOO_FEW_BRANCHES',
      severity: 'error',
      message: `"${title}" needs at least two branches.`,
    });
  }
  const defaults = decision.branches.filter((b) => b.condition === null).length;
  if (defaults === 0) {
    push({
      ...base,
      code: 'DECISION_NO_DEFAULT',
      severity: 'error',
      message: `"${title}" needs an "Otherwise" branch for requests no condition matches.`,
    });
  } else if (defaults > 1) {
    push({
      ...base,
      code: 'DECISION_MULTIPLE_DEFAULTS',
      severity: 'error',
      message: `"${title}" has ${defaults} "Otherwise" branches; keep exactly one.`,
    });
  }

  for (const branch of decision.branches) {
    const branchBase = { targetId: branch.id, targetKind: 'branch', nodeId: decision.id } as const;
    if (!branch.label.trim()) {
      push({ ...branchBase, code: 'BRANCH_LABEL_REQUIRED', severity: 'warning', message: 'Give the branch a label.' });
    }
    const range = amountRange(branch.condition);
    if (range && isEmptyRange(range)) {
      push({
        ...branchBase,
        code: 'CONDITION_EMPTY_RANGE',
        severity: 'error',
        message: `"${branch.label}": the upper amount must be greater than the lower amount.`,
      });
    }
    if (branch.condition?.op === 'in' && branch.condition.value.length === 0) {
      push({
        ...branchBase,
        code: 'CONDITION_EMPTY_LIST',
        severity: 'error',
        message: `"${branch.label}": add at least one value to match.`,
      });
    }
  }

  const ranged = rangedBranches(decision);
  if (ranged.length === 0) return;
  const { overlaps, gaps } = analyzeRanges(ranged);
  const labelOf = (id: string): string => decision.branches.find((b) => b.id === id)?.label ?? id;
  for (const overlap of overlaps) {
    push({
      ...base,
      targetId: overlap.b,
      targetKind: 'branch',
      code: 'AMOUNT_RANGES_OVERLAP',
      severity: 'error',
      message: `"${labelOf(overlap.a)}" and "${labelOf(overlap.b)}" overlap at ${formatRange(overlap.range, format)}.`,
    });
  }
  for (const gap of gaps) {
    push({
      ...base,
      code: 'AMOUNT_RANGES_GAP',
      severity: 'warning',
      message: `No range covers ${formatRange(gap, format)} in "${title}"; those requests fall through to "Otherwise".`,
    });
  }
}

/** Convenience: issues grouped by the node they should badge. */
export function issuesByNode(issues: readonly ValidationIssue[]): Map<string, ValidationIssue[]> {
  const map = new Map<string, ValidationIssue[]>();
  for (const issue of issues) {
    const ids = new Set([issue.targetId, issue.nodeId].filter((x): x is string => x !== null));
    for (const id of ids) {
      const list = map.get(id) ?? [];
      list.push(issue);
      map.set(id, list);
    }
  }
  return map;
}

export function hasErrors(issues: readonly ValidationIssue[]): boolean {
  return issues.some((i) => i.severity === 'error');
}
