import { useDraggable, useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import type { NodePath, StageNode } from '@usmansaleem10/approval-flow-core';

import { useDragState } from '../../dnd/FlowDndProvider.js';
import { splitListeners } from '../../dnd/listeners.js';
import type { DropData } from '../../dnd/resolveDrop.js';
import { useEditor } from '../../state/context.js';
import { cn } from '../ui/cn.js';
import { GripIcon, MoreIcon, PlusIcon, StageIcon } from '../ui/icons.js';
import { Menu, touchTarget } from '../ui/primitives.js';
import { IssueBadge, useOwnIssues } from './IssueBadge.js';
import { StepRow } from './StepRow.js';
import { useTreeItem } from './useTreeItem.js';

export function StageCard({
  stage,
  path,
  level,
  withinIds,
}: {
  readonly stage: StageNode;
  readonly path: NodePath;
  readonly level: number;
  readonly withinIds: readonly string[];
}) {
  const { dispatch, config } = useEditor();
  const { labels, registry, classNames, renderNodeExtras } = config;
  const drag = useDragState();
  const issues = useOwnIssues(stage.id);
  const { selected, props } = useTreeItem(stage.id, level, { expanded: stage.steps.length > 0 });
  const draggable = useDraggable({ id: `node:${stage.id}`, data: { type: 'node', id: stage.id } });
  const dropData: DropData = { type: 'stage', stageId: stage.id, withinIds };
  const droppable = useDroppable({ id: `stage:${stage.id}`, data: dropData });

  const resolution = drag.resolution;
  const overThis = drag.overId === `stage:${stage.id}` || stage.steps.some((s) => s.id === drag.overId);
  const indicator =
    overThis && resolution?.ok && resolution.indicator?.type === 'step-gap' ? resolution.indicator.index : null;
  const overInvalid = overThis && resolution?.ok === false;
  const acceptsDrag = drag.active?.type === 'step' || drag.active?.type === 'palette-step';
  const name = stage.title || labels.untitled;
  const hasErrors = issues.some((i) => i.severity === 'error');

  return (
    <div
      ref={(el) => {
        droppable.setNodeRef(el);
        draggable.setNodeRef(el);
        draggable.setActivatorNodeRef(el);
      }}
      {...props}
      aria-describedby={draggable.attributes['aria-describedby']}
      onKeyDown={splitListeners(draggable.listeners).onKeyDown}
      data-raf-node-kind="stage"
      className={cn(
        'raf:relative raf:w-(--raf-stage-w) raf:rounded-xl raf:border raf:bg-card raf:text-card-foreground raf:shadow-card raf:transition-[box-shadow,border-color,opacity] raf:duration-200 raf:outline-none',
        selected
          ? 'raf:border-primary raf:ring-2 raf:ring-primary/25'
          : hasErrors
            ? 'raf:border-danger/50'
            : 'raf:border-border',
        draggable.isDragging && 'raf:opacity-40',
        overThis && !overInvalid && acceptsDrag && 'raf:border-primary raf:ring-2 raf:ring-primary/20',
        overInvalid && 'raf:cursor-not-allowed raf:border-danger raf:ring-2 raf:ring-danger/20',
        classNames.stage,
      )}
    >
      <div
        onPointerDown={splitListeners(draggable.listeners).onPointerDown}
        className="raf:group/header raf:flex raf:cursor-grab raf:touch-none raf:items-center raf:gap-2 raf:px-2.5 raf:pt-2.5 raf:pb-2 raf:active:cursor-grabbing"
      >
        <span
          aria-hidden="true"
          className="raf:text-muted-foreground/60 raf:opacity-0 raf:transition-opacity raf:group-hover/header:opacity-100 raf:coarse:opacity-100"
        >
          <GripIcon size={14} />
        </span>
        <span
          aria-hidden="true"
          className="raf:grid raf:size-7 raf:place-items-center raf:rounded-lg raf:bg-primary/10 raf:text-primary"
        >
          <StageIcon />
        </span>
        <div className="raf:flex raf:min-w-0 raf:flex-1 raf:flex-col">
          <span dir="auto" className="raf:truncate raf:text-sm raf:font-semibold">
            {name}
          </span>
          <span dir="auto" className="raf:text-xs raf:text-muted-foreground">
            {labels.stepCount(stage.steps.length)}
          </span>
        </div>
        {renderNodeExtras?.(stage)}
        <IssueBadge issues={issues} />
        <Menu
          label={labels.moreActions(name)}
          tooltip={labels.moreActions(name)}
          items={[
            {
              key: 'duplicate',
              label: labels.duplicate,
              onSelect: () => dispatch({ type: 'duplicate', id: stage.id }),
            },
            {
              key: 'up',
              label: labels.moveUp,
              onSelect: () => dispatch({ type: 'nudge', id: stage.id, direction: -1 }),
            },
            {
              key: 'down',
              label: labels.moveDown,
              onSelect: () => dispatch({ type: 'nudge', id: stage.id, direction: 1 }),
            },
            'separator',
            {
              key: 'delete',
              label: labels.remove,
              danger: true,
              onSelect: () => dispatch({ type: 'remove', id: stage.id }),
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
                'raf:inline-flex raf:size-7 raf:items-center raf:justify-center raf:rounded-md raf:text-muted-foreground raf:hover:bg-accent raf:hover:text-foreground',
                touchTarget,
              )}
            >
              <MoreIcon />
            </button>
          }
        />
      </div>

      <SortableContext
        id={`steps:${stage.id}`}
        items={stage.steps.map((s) => s.id)}
        strategy={verticalListSortingStrategy}
      >
        <ul
          role="group"
          className="raf:mx-1.5 raf:flex raf:flex-col raf:gap-0.5 raf:border-t raf:border-border raf:pt-1.5"
        >
          {stage.steps.map((step, index) => (
            <StepRow
              key={step.id}
              step={step}
              stageId={stage.id}
              index={index}
              count={stage.steps.length}
              level={level + 1}
              withinIds={withinIds}
              indicator={
                indicator === index
                  ? 'before'
                  : indicator === stage.steps.length && index === stage.steps.length - 1
                    ? 'after'
                    : null
              }
            />
          ))}
          {stage.steps.length === 0 ? (
            <li
              role="none"
              className={cn(
                'raf:flex raf:h-12 raf:items-center raf:justify-center raf:rounded-lg raf:border raf:border-dashed raf:text-xs raf:text-muted-foreground raf:transition-colors',
                indicator !== null ? 'raf:border-primary raf:bg-primary/5 raf:text-primary' : 'raf:border-border',
              )}
            >
              {labels.emptyStage}
            </li>
          ) : null}
        </ul>
      </SortableContext>

      <div className="raf:p-1.5">
        <Menu
          label={labels.addStep}
          align="start"
          items={registry.list.map((kind) => ({
            key: kind.key,
            label: kind.label,
            description: kind.description,
            icon: kind.icon,
            onSelect: () =>
              dispatch({ type: 'insertStep', at: { stage: path, index: stage.steps.length }, step: kind.create() }),
          }))}
          trigger={
            <button
              type="button"
              tabIndex={-1}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className={cn(
                'raf:flex raf:h-7 raf:w-full raf:items-center raf:gap-1.5 raf:rounded-md raf:px-2 raf:text-xs raf:font-medium raf:text-muted-foreground raf:transition-colors raf:hover:bg-accent raf:hover:text-foreground raf:data-[state=open]:bg-accent',
                touchTarget,
              )}
            >
              <PlusIcon size={12} />
              {labels.addStep}
            </button>
          }
        />
      </div>
    </div>
  );
}
