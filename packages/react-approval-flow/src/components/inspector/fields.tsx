import type { IssueCode, ValidationIssue } from '@usmansaleem10/approval-flow-core';
import { useId, useState } from 'react';

import type { FlowBuilderLabels } from '../../i18n/labels.js';
import { Field, Input, describedBy } from '../ui/primitives.js';

/** Which inspector field a validation issue belongs to. Unlisted codes show at the top. */
const FIELD_OF: Partial<Record<IssueCode, string>> = {
  STEP_CAPTION_REQUIRED: 'caption',
  APPROVER_REFS_REQUIRED: 'refs',
  MIN_APPROVALS_INVALID: 'minApprovals',
  MIN_APPROVALS_EXCEEDS_USERS: 'minApprovals',
  SLA_REQUIRED: 'sla',
  NOTIFICATION_RECIPIENTS_REQUIRED: 'to',
  TASK_ACTION_REQUIRED: 'action',
  STAGE_TITLE_REQUIRED: 'title',
  BRANCH_LABEL_REQUIRED: 'label',
  CONDITION_EMPTY_RANGE: 'condition',
  CONDITION_EMPTY_LIST: 'condition',
  FLOW_NAME_REQUIRED: 'name',
};

export function fieldOf(issue: ValidationIssue): string | null {
  return FIELD_OF[issue.code] ?? null;
}

/** Message for one field, already localised, or undefined. */
export function fieldError(
  issues: readonly ValidationIssue[],
  field: string,
  labels: FlowBuilderLabels,
): string | undefined {
  const issue = issues.find((i) => fieldOf(i) === field);
  return issue ? labels.issueMessage(issue) : undefined;
}

export function TextField({
  label,
  value,
  onChange,
  error,
  hint,
  placeholder,
  autoFocusKey,
  list,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | undefined;
  hint?: string;
  placeholder?: string;
  autoFocusKey?: string;
  list?: string;
}) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id} error={error} hint={hint}>
      <Input
        id={id}
        value={value}
        placeholder={placeholder}
        list={list}
        data-raf-autofocus={autoFocusKey}
        onChange={(e) => onChange(e.target.value)}
        {...describedBy(id, error, hint)}
      />
    </Field>
  );
}

/**
 * A number input that keeps the raw text while typing ("1.", "") and reports
 * parsed values. Empty input reports `null`.
 */
export function NumberField({
  label,
  value,
  onChange,
  error,
  hint,
  min,
  step,
  prefix,
}: {
  label: string;
  value: number | null;
  onChange: (value: number | null) => void;
  error?: string | undefined;
  hint?: string;
  min?: number;
  step?: number;
  prefix?: string | undefined;
}) {
  const id = useId();
  const [draft, setDraft] = useState(value === null ? '' : String(value));
  const [synced, setSynced] = useState(value);
  // When the value changes from outside (undo, another field), show it, unless the draft already means it.
  if (value !== synced) {
    setSynced(value);
    const parsed = draft.trim() === '' ? null : Number(draft);
    if (parsed !== value) setDraft(value === null ? '' : String(value));
  }

  return (
    <Field label={label} htmlFor={id} error={error} hint={hint}>
      <div className="raf:relative">
        {prefix ? (
          <span className="raf:pointer-events-none raf:absolute raf:inset-y-0 raf:start-2.5 raf:flex raf:items-center raf:text-xs raf:text-muted-foreground">
            {prefix}
          </span>
        ) : null}
        <Input
          id={id}
          type="number"
          inputMode="decimal"
          value={draft}
          min={min}
          step={step}
          className={prefix ? 'raf:ps-7' : undefined}
          onChange={(e) => {
            setDraft(e.target.value);
            const raw = e.target.value.trim();
            if (raw === '') onChange(null);
            else if (Number.isFinite(Number(raw))) onChange(Number(raw));
          }}
          {...describedBy(id, error, hint)}
        />
      </div>
    </Field>
  );
}
