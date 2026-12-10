import {
  type ApprovalStep,
  type CustomStep,
  type CustomStepValidator,
  type JsonValue,
  type Step,
  createApprovalStep,
  createCustomStep,
  createNotificationStep,
  createTaskStep,
} from '@usmansaleem10/approval-flow-core';
import type { ComponentType, ReactNode } from 'react';

import type { FlowBuilderLabels } from '../i18n/labels.js';
import { ApprovalIcon, CustomIcon, NotificationIcon, TaskIcon } from '../components/ui/icons.js';

/** Props passed to a step kind's inspector form. */
export interface StepInspectorProps<S extends Step = Step> {
  readonly step: S;
  /** Applies an update. Rapid edits to the same field are merged into one undo entry. */
  readonly onChange: (updater: (step: S) => S, field?: string) => void;
  readonly labels: FlowBuilderLabels;
  /** Validation messages for this step, already passed through `labels.issueMessage`. */
  readonly issues: readonly string[];
}

/**
 * Describes how the builder presents and edits one kind of step.
 * Built-in kinds use the keys `approval`, `notification` and `task`;
 * custom kinds use `custom:<type>` (see {@link defineCustomStepKind}).
 */
export interface StepKindDefinition<S extends Step = Step> {
  readonly key: string;
  readonly label: string;
  readonly description: string;
  readonly icon: ReactNode;
  /** A new step of this kind, inserted from the palette or the "Add step" menu. */
  readonly create: () => S;
  /** Secondary text in the step row, e.g. "Reporting line · 8 h". */
  readonly summary?: (step: S, labels: FlowBuilderLabels) => ReactNode;
  /** Replaces the whole row body (icon, caption, summary). */
  readonly renderContent?: (step: S) => ReactNode;
  /** Form shown in the inspector below the caption field. */
  readonly Inspector?: ComponentType<StepInspectorProps<S>>;
  /** Extra validation (custom kinds only); messages appear in the issues list and on the row. */
  readonly validate?: CustomStepValidator;
}

/** Registry key for a step. */
export function stepKey(step: Step): string {
  return step.kind === 'custom' ? `custom:${step.type}` : step.kind;
}

function formatSla(minutes: number): string {
  if (minutes <= 0) return 'no SLA';
  const hours = minutes / 60;
  return hours >= 48 && Number.isInteger(hours / 24) ? `${hours / 24} d` : `${+hours.toFixed(1)} h`;
}

const approvalKind: StepKindDefinition<ApprovalStep> = {
  key: 'approval',
  label: 'Approval',
  description: 'Someone must approve before the flow continues',
  icon: <ApprovalIcon />,
  create: () => createApprovalStep({ approver: { kind: 'role', refs: [] } }),
  summary: (step, labels) => {
    const who = step.approver.refs.length > 0 ? step.approver.refs.join(', ') : '—';
    const quorum = step.minApprovals > 1 ? ` · ${step.minApprovals} of ${step.approver.refs.length}` : '';
    return `${labels.approverKindName[step.approver.kind]}: ${who}${quorum} · ${formatSla(step.slaMinutes)}`;
  },
};

const notificationKind: StepKindDefinition<Extract<Step, { kind: 'notification' }>> = {
  key: 'notification',
  label: 'Notification',
  description: 'Send an email, SMS or in-app message',
  icon: <NotificationIcon />,
  create: () => createNotificationStep(),
  summary: (step, labels) => `${labels.channelName[step.channel]} → ${step.to.join(', ') || '—'}`,
};

const taskKind: StepKindDefinition<Extract<Step, { kind: 'task' }>> = {
  key: 'task',
  label: 'Background task',
  description: 'Run an action such as reserving budget',
  icon: <TaskIcon />,
  create: () => createTaskStep(),
  summary: (step) => step.action || '—',
};

export const builtInStepKinds: readonly StepKindDefinition[] = [
  approvalKind as unknown as StepKindDefinition,
  notificationKind as unknown as StepKindDefinition,
  taskKind as unknown as StepKindDefinition,
];

export interface CustomStepKindOptions<D extends Record<string, JsonValue>> {
  /** Stored in `CustomStep.type`; must be unique. */
  readonly type: string;
  readonly label: string;
  readonly description: string;
  readonly icon?: ReactNode;
  /** Initial `data` for new steps. */
  readonly defaults: D;
  readonly caption?: string;
  readonly summary?: (data: D, step: CustomStep) => ReactNode;
  readonly Inspector?: ComponentType<StepInspectorProps<CustomStep & { readonly data: D }>>;
  readonly validate?: (data: D, step: CustomStep) => readonly string[];
}

/**
 * Registers a host-defined step kind with its own data, row summary,
 * inspector form and validation.
 *
 * @example
 * const quoteStep = defineCustomStepKind({
 *   type: 'collect_quotes',
 *   label: 'Collect quotes',
 *   description: 'Ask suppliers for competing quotes',
 *   defaults: { minQuotes: 3 },
 *   summary: (d) => `${d.minQuotes} quotes`,
 *   validate: (d) => (d.minQuotes < 1 ? ['Ask for at least one quote.'] : []),
 *   Inspector: QuoteForm,
 * });
 * <FlowBuilder stepKinds={[quoteStep]} />
 */
export function defineCustomStepKind<D extends Record<string, JsonValue>>(
  options: CustomStepKindOptions<D>,
): StepKindDefinition {
  const dataOf = (step: Step) => (step as CustomStep).data as D;
  const definition: StepKindDefinition<CustomStep> = {
    key: `custom:${options.type}`,
    label: options.label,
    description: options.description,
    icon: options.icon ?? <CustomIcon />,
    create: () => createCustomStep(options.type, { caption: options.caption ?? options.label, data: options.defaults }),
    ...(options.summary ? { summary: (step: CustomStep) => options.summary?.(dataOf(step), step) } : {}),
    ...(options.Inspector
      ? { Inspector: options.Inspector as unknown as ComponentType<StepInspectorProps<CustomStep>> }
      : {}),
    ...(options.validate ? { validate: (step: CustomStep) => options.validate?.(dataOf(step), step) ?? [] } : {}),
  };
  return definition as unknown as StepKindDefinition;
}

export interface StepKindRegistry {
  readonly list: readonly StepKindDefinition[];
  readonly get: (step: Step) => StepKindDefinition;
  readonly byKey: (key: string) => StepKindDefinition | undefined;
  /** Validators for custom kinds, in the shape `validate()` from core expects. */
  readonly validators: Readonly<Record<string, CustomStepValidator>>;
}

const fallbackKind = (step: Step): StepKindDefinition => ({
  key: stepKey(step),
  label: step.kind === 'custom' ? step.type : step.kind,
  description: '',
  icon: <CustomIcon />,
  create: () => step,
});

/** Merges built-in kinds with host kinds; a host entry with a built-in key overrides it. */
export function createStepKindRegistry(extra: readonly StepKindDefinition[] = []): StepKindRegistry {
  const map = new Map<string, StepKindDefinition>();
  for (const kind of builtInStepKinds) map.set(kind.key, kind);
  for (const kind of extra) map.set(kind.key, { ...map.get(kind.key), ...kind });
  const list = [...map.values()];
  const validators: Record<string, CustomStepValidator> = {};
  for (const kind of list) {
    if (kind.key.startsWith('custom:') && kind.validate) validators[kind.key.slice(7)] = kind.validate;
  }
  return {
    list,
    get: (step) => map.get(stepKey(step)) ?? fallbackKind(step),
    byKey: (key) => map.get(key),
    validators,
  };
}
