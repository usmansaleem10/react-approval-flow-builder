import { AMOUNT_FIELD, type Condition, type ConditionOp } from '@usmansaleem10/approval-flow-core';
import { useId } from 'react';

import { useEditor } from '../../state/context.js';
import { TagInput } from '../ui/TagInput.js';
import { Field, Select, describedBy } from '../ui/primitives.js';
import { NumberField, TextField } from './fields.js';

const RANGE_OPS: readonly ConditionOp[] = ['between', 'gte', 'lt'];
const VALUE_OPS: readonly ConditionOp[] = ['eq', 'in'];
const FIELDS = ['amount', 'department', 'priority'] as const;

export function currencySymbol(currency = 'EUR', locale = 'en'): string {
  try {
    return (
      new Intl.NumberFormat(locale, { style: 'currency', currency }).formatToParts(0).find((p) => p.type === 'currency')
        ?.value ?? currency
    );
  } catch {
    return currency;
  }
}

/** Converts a condition to another operator, keeping as much of its value as makes sense. */
export function convertCondition(condition: Condition, op: ConditionOp): Condition {
  const field = condition.field;
  const numeric =
    condition.op === 'between' ? condition.value.min : typeof condition.value === 'number' ? condition.value : 0;
  const text =
    condition.op === 'in' ? (condition.value[0] ?? '') : condition.op === 'eq' ? String(condition.value) : '';
  switch (op) {
    case 'between':
      return {
        field,
        op,
        value: { min: numeric, max: condition.op === 'between' ? condition.value.max : numeric + 1000 },
      };
    case 'gte':
      return { field, op, value: numeric };
    case 'lt':
      return { field, op, value: condition.op === 'between' ? condition.value.max : numeric };
    case 'eq':
      return { field, op, value: text };
    case 'in':
      return { field, op, value: text ? [text] : [] };
  }
}

export function ConditionEditor({
  condition,
  onChange,
  error,
}: {
  condition: Condition;
  onChange: (next: Condition, field: string) => void;
  error?: string | undefined;
}) {
  const { config } = useEditor();
  const { labels, format } = config;
  const fieldId = useId();
  const opId = useId();
  const valueId = useId();
  const isAmount = condition.field === AMOUNT_FIELD;
  const ops = isAmount ? RANGE_OPS : VALUE_OPS;
  const known = (FIELDS as readonly string[]).includes(condition.field);
  const symbol = currencySymbol(format.currency, format.locale);

  const setField = (field: string) => {
    const nextIsAmount = field === AMOUNT_FIELD;
    if (nextIsAmount === isAmount) onChange({ ...condition, field }, 'field');
    else onChange(convertCondition({ ...condition, field }, nextIsAmount ? 'gte' : 'eq'), 'field');
  };

  return (
    <div className="raf:flex raf:flex-col raf:gap-3 raf:rounded-lg raf:border raf:border-border raf:bg-muted/40 raf:p-3">
      <div className="raf:grid raf:grid-cols-2 raf:gap-2">
        <Field label={labels.field} htmlFor={fieldId}>
          <Select
            id={fieldId}
            value={known ? condition.field : '__other'}
            onChange={(e) => setField(e.target.value === '__other' ? 'cost_center' : e.target.value)}
          >
            <option value="amount">Amount</option>
            <option value="department">Department</option>
            <option value="priority">Priority</option>
            <option value="__other">Other field…</option>
          </Select>
        </Field>
        <Field label={labels.operator} htmlFor={opId}>
          <Select
            id={opId}
            value={condition.op}
            onChange={(e) => onChange(convertCondition(condition, e.target.value as ConditionOp), 'op')}
          >
            {ops.map((op) => (
              <option key={op} value={op}>
                {labels.operatorName[op]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {known ? null : (
        <TextField
          label={labels.field}
          value={condition.field}
          onChange={(field) => onChange({ ...condition, field }, 'fieldName')}
        />
      )}
      {condition.op === 'between' ? (
        <div className="raf:grid raf:grid-cols-2 raf:gap-2">
          <NumberField
            label={labels.amountFrom}
            prefix={isAmount ? symbol : undefined}
            min={0}
            value={condition.value.min}
            onChange={(min) => onChange({ ...condition, value: { ...condition.value, min: min ?? 0 } }, 'min')}
          />
          <NumberField
            label={labels.amountTo}
            prefix={isAmount ? symbol : undefined}
            min={0}
            value={condition.value.max}
            error={error}
            onChange={(max) => onChange({ ...condition, value: { ...condition.value, max: max ?? 0 } }, 'max')}
          />
        </div>
      ) : condition.op === 'gte' || condition.op === 'lt' ? (
        <NumberField
          label={labels.value}
          prefix={isAmount ? symbol : undefined}
          min={0}
          value={condition.value}
          error={error}
          onChange={(value) => onChange({ ...condition, value: value ?? 0 }, 'value')}
        />
      ) : condition.op === 'eq' ? (
        <TextField
          label={labels.value}
          value={String(condition.value)}
          error={error}
          onChange={(value) => onChange({ ...condition, value }, 'value')}
        />
      ) : (
        <Field label={labels.values} htmlFor={valueId} error={error}>
          <TagInput
            id={valueId}
            value={condition.value}
            invalid={Boolean(error)}
            describedBy={describedBy(valueId, error, undefined)['aria-describedby'] as string | undefined}
            onChange={(value) => onChange({ ...condition, value }, 'values')}
            placeholder={labels.addTag}
          />
        </Field>
      )}
    </div>
  );
}
