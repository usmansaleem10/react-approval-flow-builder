import { type StepInspectorProps, defineCustomStepKind } from '@usmansaleem10/react-approval-flow';
import type { CustomStep } from '@usmansaleem10/approval-flow-core';
import { useId } from 'react';

interface QuoteData {
  [key: string]: number;
  minQuotes: number;
  deadlineDays: number;
}

/** The host app's own inspector form for its custom step kind. */
function QuoteForm({ step, onChange }: StepInspectorProps<CustomStep & { readonly data: QuoteData }>) {
  const quotesId = useId();
  const daysId = useId();
  const set = (key: 'minQuotes' | 'deadlineDays', value: number) =>
    onChange((s) => ({ ...s, data: { ...s.data, [key]: value } }), key);
  return (
    <div className="grid grid-cols-2 gap-2">
      <div className="flex flex-col gap-1.5">
        <label htmlFor={quotesId} className="text-xs font-medium text-[var(--raf-c-muted-foreground)]">
          Minimum quotes
        </label>
        <input
          id={quotesId}
          type="number"
          min={1}
          value={step.data.minQuotes}
          onChange={(e) => set('minQuotes', Number(e.target.value))}
          className="h-8 rounded-md border border-[var(--raf-c-input)] bg-[var(--raf-c-card)] px-2.5 text-sm"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={daysId} className="text-xs font-medium text-[var(--raf-c-muted-foreground)]">
          Deadline (days)
        </label>
        <input
          id={daysId}
          type="number"
          min={1}
          value={step.data.deadlineDays}
          onChange={(e) => set('deadlineDays', Number(e.target.value))}
          className="h-8 rounded-md border border-[var(--raf-c-input)] bg-[var(--raf-c-card)] px-2.5 text-sm"
        />
      </div>
    </div>
  );
}

/** A host-defined step kind: ask suppliers for competing quotes. */
export const quoteStepKind = defineCustomStepKind<QuoteData>({
  type: 'collect_quotes',
  label: 'Collect quotes',
  description: 'Ask suppliers for competing quotes (custom kind)',
  defaults: { minQuotes: 3, deadlineDays: 5 },
  summary: (data) => `${data.minQuotes} quotes within ${data.deadlineDays} days`,
  validate: (data) => (data.minQuotes < 1 ? ['Ask for at least one quote.'] : []),
  Inspector: QuoteForm,
});
