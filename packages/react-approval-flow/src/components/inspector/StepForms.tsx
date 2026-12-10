import {
  APPROVER_KINDS,
  type ApprovalStep,
  type ApproverKind,
  NOTIFICATION_CHANNELS,
  type NotificationChannel,
  type NotificationStep,
  type TaskStep,
  type ValidationIssue,
} from '@usmansaleem10/approval-flow-core';
import { useId } from 'react';

import type { FlowBuilderLabels } from '../../i18n/labels.js';
import { TagInput } from '../ui/TagInput.js';
import { Field, Segmented, Select, Switch, describedBy } from '../ui/primitives.js';
import { NumberField, TextField, fieldError } from './fields.js';

export interface FormProps<S> {
  readonly step: S;
  readonly onChange: (updater: (step: S) => S, field?: string) => void;
  readonly issues: readonly ValidationIssue[];
  readonly labels: FlowBuilderLabels;
  /** Suggestions for tag inputs, keyed by approver kind or field name. */
  readonly suggestions: FlowBuilderSuggestions;
}

/** Autocomplete values offered in tag inputs. */
export interface FlowBuilderSuggestions {
  readonly approverRefs?: Partial<Record<ApproverKind, readonly string[]>>;
  readonly editableFields?: readonly string[];
  readonly recipients?: readonly string[];
  readonly actions?: readonly string[];
}

export function ApprovalForm({ step, onChange, issues, labels, suggestions }: FormProps<ApprovalStep>) {
  const kindId = useId();
  const refsId = useId();
  const fieldsId = useId();
  const refsError = fieldError(issues, 'refs', labels);
  const minError = fieldError(issues, 'minApprovals', labels);
  const slaError = fieldError(issues, 'sla', labels);
  const refsHint = labels.approverRefsHint[step.approver.kind];

  return (
    <>
      <Field label={labels.approverKind} htmlFor={kindId}>
        <Select
          id={kindId}
          value={step.approver.kind}
          onChange={(e) => {
            const kind = e.target.value as ApproverKind;
            onChange((s) => ({ ...s, approver: { ...s.approver, kind } }), 'approverKind');
          }}
        >
          {APPROVER_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {labels.approverKindName[kind]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={labels.approverRefs} htmlFor={refsId} error={refsError} hint={refsHint}>
        <TagInput
          id={refsId}
          value={step.approver.refs}
          suggestions={suggestions.approverRefs?.[step.approver.kind] ?? []}
          placeholder={refsHint}
          invalid={Boolean(refsError)}
          describedBy={describedBy(refsId, refsError, refsHint)['aria-describedby'] as string | undefined}
          onChange={(refs) => onChange((s) => ({ ...s, approver: { ...s.approver, refs } }))}
        />
      </Field>
      <div className="raf:grid raf:grid-cols-2 raf:gap-2">
        <NumberField
          label={labels.minApprovals}
          value={step.minApprovals}
          min={1}
          step={1}
          error={minError}
          onChange={(value) => onChange((s) => ({ ...s, minApprovals: value ?? 0 }), 'minApprovals')}
        />
        <NumberField
          label={labels.slaHours}
          value={step.slaMinutes > 0 ? +(step.slaMinutes / 60).toFixed(2) : null}
          min={0}
          step={0.5}
          error={slaError}
          onChange={(hours) =>
            onChange((s) => ({ ...s, slaMinutes: hours === null ? 0 : Math.round(hours * 60) }), 'sla')
          }
        />
      </div>
      <p className="raf:-mt-2 raf:text-xs raf:text-muted-foreground">{labels.slaHint}</p>
      <Field label={labels.editableFields} htmlFor={fieldsId}>
        <TagInput
          id={fieldsId}
          value={step.editableFields}
          suggestions={suggestions.editableFields ?? []}
          placeholder={labels.addTag}
          onChange={(editableFields) => onChange((s) => ({ ...s, editableFields }))}
        />
      </Field>
      <Switch
        label={labels.allowIncrease}
        hint={labels.allowIncreaseHint}
        checked={step.allowIncrease}
        onCheckedChange={(allowIncrease) => onChange((s) => ({ ...s, allowIncrease }))}
      />
    </>
  );
}

export function NotificationForm({ step, onChange, issues, labels, suggestions }: FormProps<NotificationStep>) {
  const toId = useId();
  const toError = fieldError(issues, 'to', labels);
  return (
    <>
      <div className="raf:flex raf:flex-col raf:gap-1.5">
        <span className="raf:text-xs raf:font-medium raf:text-muted-foreground">{labels.channel}</span>
        <Segmented<NotificationChannel>
          label={labels.channel}
          value={step.channel}
          onValueChange={(channel) => onChange((s) => ({ ...s, channel }))}
          options={NOTIFICATION_CHANNELS.map((c) => ({ value: c, label: labels.channelName[c] }))}
        />
      </div>
      <Field label={labels.recipients} htmlFor={toId} error={toError}>
        <TagInput
          id={toId}
          value={step.to}
          suggestions={suggestions.recipients ?? ['requester', 'approvers', 'procurement_team']}
          invalid={Boolean(toError)}
          describedBy={describedBy(toId, toError, undefined)['aria-describedby'] as string | undefined}
          placeholder={labels.addTag}
          onChange={(to) => onChange((s) => ({ ...s, to }))}
        />
      </Field>
    </>
  );
}

export function TaskForm({ step, onChange, issues, labels, suggestions }: FormProps<TaskStep>) {
  const listId = useId();
  const error = fieldError(issues, 'action', labels);
  return (
    <>
      <TextField
        label={labels.action}
        value={step.action}
        error={error}
        list={listId}
        onChange={(action) => onChange((s) => ({ ...s, action }), 'action')}
      />
      <datalist id={listId}>
        {(suggestions.actions ?? ['reserve_budget', 'create_purchase_order', 'sync_to_erp', 'archive_document']).map(
          (a) => (
            <option key={a} value={a} />
          ),
        )}
      </datalist>
    </>
  );
}
