import { useSortable } from '@dnd-kit/sortable';
import type { Step } from '@usmansaleem10/approval-flow-core';
import type { CSSProperties } from 'react';

import { useDragState } from '../../dnd/FlowDndProvider.js';
import { splitListeners } from '../../dnd/listeners.js';
import type { DropData } from '../../dnd/resolveDrop.js';
import { useEditor } from '../../state/context.js';
import { cn } from '../ui/cn.js';
import { GripIcon, MoreIcon } from '../ui/icons.js';
import { Menu, touchTarget } from '../ui/primitives.js';
import { IssueBadge, useOwnIssues } from './IssueBadge.js';
import { useTreeItem } from './useTreeItem.js';

/** Icon tile colours per step kind, all from tokens. */
export const STEP_TONES: Record<string, string> = {
  approval: 'raf:bg-primary/10 raf:text-primary',
  notification: 'raf:bg-warning/15 raf:text-warning',
  task: 'raf:bg-muted raf:text-muted-foreground',
  custom: 'raf:bg-success/15 raf:text-success',
};

export interface StepRowProps {
  readonly step: Step;
  readonly stageId: string;
  readonly index: number;
  readonly count: number;
  readonly level: number;
  readonly withinIds: readonly string[];
  /** Show a drop line before or after this row. */
  readonly indicator: 'before' | 'after' | null;
}

export function StepRow({ step, stageId, index, count, level, withinIds, indicator }: StepRowProps) {
  const { dispatch, config, zoom } = useEditor();
  const { labels, registry, classNames } = config;
  const drag = useDragState();
  const kind = registry.get(step);
  const issues = useOwnIssues(step.id);
  const { selected, props } = useTreeItem(step.id, level);
  const data: DropData = { type: 'step', id: step.id, stageId, withinIds };
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: step.id,
    data,
  });

  // dnd-kit measures in screen pixels; the canvas is zoomed, so scale transforms back.
  const style: CSSProperties = {
    transform: transform ? `translate3d(${transform.x / zoom}px, ${transform.y / zoom}px, 0)` : undefined,
    transition,
  };

  const name = step.caption || labels.untitled;
  const tone = STEP_TONES[step.kind] ?? STEP_TONES.custom;
  const overInvalid = drag.overId === step.id && drag.resolution?.ok === false;

  return (
    <li
      ref={(el) => {
        setNodeRef(el);
        setActivatorNodeRef(el);
      }}
      {...props}
      aria-describedby={attributes['aria-describedby']}
      aria-posinset={index + 1}
      aria-setsize={count}
      onKeyDown={splitListeners(listeners).onKeyDown}
      onPointerDown={splitListeners(listeners).onPointerDown}
      style={style}
      data-raf-step-kind={step.kind}
      className={cn(
        'raf:group/step raf:relative raf:flex raf:min-h-(--raf-step-h) raf:cursor-grab raf:touch-none raf:items-center raf:gap-2 raf:rounded-lg raf:px-1.5 raf:py-1 raf:transition-colors raf:duration-150 raf:outline-none raf:active:cursor-grabbing',
        selected ? 'raf:bg-primary/8 raf:ring-2 raf:ring-primary/70' : 'raf:hover:bg-accent/70',
        isDragging && 'raf:opacity-40',
        overInvalid && 'raf:cursor-not-allowed raf:ring-1 raf:ring-danger/60',
        classNames.step,
      )}
    >
      {indicator ? (
        <span
          aria-hidden="true"
          className={cn(
            'raf:pointer-events-none raf:absolute raf:inset-x-1 raf:h-0.5 raf:rounded-full raf:bg-primary',
            indicator === 'before' ? 'raf:-top-px' : 'raf:-bottom-px',
          )}
        />
      ) : null}
      <span
        aria-hidden="true"
        className="raf:text-muted-foreground/70 raf:opacity-0 raf:transition-opacity raf:group-hover/step:opacity-100 raf:coarse:opacity-100"
      >
        <GripIcon size={14} />
      </span>
      <span
        aria-hidden="true"
        className={cn('raf:grid raf:size-6 raf:shrink-0 raf:place-items-center raf:rounded-md', tone)}
      >
        {kind.icon}
      </span>
      {kind.renderContent ? (
        <div className="raf:min-w-0 raf:flex-1">{kind.renderContent(step)}</div>
      ) : (
        <div className="raf:flex raf:min-w-0 raf:flex-1 raf:flex-col">
          <span dir="auto" className="raf:truncate raf:text-sm raf:font-medium">
            {name}
          </span>
          {kind.summary ? (
            <span dir="auto" className="raf:truncate raf:text-xs raf:text-muted-foreground">
              {kind.summary(step, labels)}
            </span>
          ) : null}
        </div>
      )}
      <IssueBadge issues={issues} />
      <Menu
        label={labels.moreActions(name)}
        tooltip={labels.moreActions(name)}
        items={[
          { key: 'duplicate', label: labels.duplicate, onSelect: () => dispatch({ type: 'duplicate', id: step.id }) },
          { key: 'up', label: labels.moveUp, onSelect: () => dispatch({ type: 'nudge', id: step.id, direction: -1 }) },
          {
            key: 'down',
            label: labels.moveDown,
            onSelect: () => dispatch({ type: 'nudge', id: step.id, direction: 1 }),
          },
          'separator',
          {
            key: 'delete',
            label: labels.remove,
            danger: true,
            onSelect: () => dispatch({ type: 'remove', id: step.id }),
          },
        ]}
        trigger={
          <button
            type="button"
            tabIndex={-1}
            aria-label={labels.moreActions(name)}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              'raf:inline-flex raf:size-6 raf:shrink-0 raf:items-center raf:justify-center raf:rounded-md raf:text-muted-foreground raf:opacity-0 raf:transition-opacity raf:group-hover/step:opacity-100 raf:hover:bg-accent raf:hover:text-foreground raf:data-[state=open]:opacity-100',
              selected && 'raf:opacity-100',
              touchTarget,
              'raf:coarse:opacity-100',
            )}
          >
            <MoreIcon />
          </button>
        }
      />
    </li>
  );
}
