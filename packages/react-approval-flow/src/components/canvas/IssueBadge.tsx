import type { ValidationIssue } from '@usmansaleem10/approval-flow-core';

import { useEditor } from '../../state/context.js';
import { cn } from '../ui/cn.js';
import { AlertIcon } from '../ui/icons.js';
import { Tooltip } from '../ui/primitives.js';

/** Issues that target exactly this item. */
export function useOwnIssues(id: string): readonly ValidationIssue[] {
  const { issuesById } = useEditor();
  return (issuesById.get(id) ?? []).filter((issue) => issue.targetId === id);
}

/** A compact warning badge with the issue messages in a tooltip. Renders nothing when there are none. */
export function IssueBadge({
  issues,
  className,
}: {
  readonly issues: readonly ValidationIssue[];
  readonly className?: string;
}) {
  const { config } = useEditor();
  if (issues.length === 0) return null;
  const hasError = issues.some((i) => i.severity === 'error');
  const label = config.labels.issueCount(issues.length);
  return (
    <Tooltip
      content={
        <ul className="raf:flex raf:max-w-64 raf:flex-col raf:gap-1">
          {issues.map((issue) => (
            <li key={issue.key}>{config.labels.issueMessage(issue)}</li>
          ))}
        </ul>
      }
    >
      <span
        role="img"
        aria-label={label}
        data-raf-issue-badge={hasError ? 'error' : 'warning'}
        className={cn(
          'raf:inline-flex raf:h-5 raf:shrink-0 raf:items-center raf:gap-0.5 raf:rounded-full raf:px-1.5 raf:text-[11px] raf:font-semibold',
          hasError ? 'raf:bg-danger/12 raf:text-danger' : 'raf:bg-warning/15 raf:text-warning',
          className,
        )}
      >
        <AlertIcon size={12} />
        {issues.length}
      </span>
    </Tooltip>
  );
}
