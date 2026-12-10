import { useDraggable } from '@dnd-kit/core';
import { SortableContext, horizontalListSortingStrategy, useSortable } from '@dnd-kit/sortable';
import {
  type Branch,
  type DecisionNode,
  type EndNode,
  type FlowNode,
  type NodePath,
  type Sequence,
  type SequencePath,
  describeBranch,
  isTerminated,
} from '@usmansaleem10/approval-flow-core';
import { type CSSProperties, Fragment } from 'react';

import { useDragState } from '../../dnd/FlowDndProvider.js';
import { splitListeners } from '../../dnd/listeners.js';
import type { DropData } from '../../dnd/resolveDrop.js';
import { useEditor } from '../../state/context.js';
import { cn } from '../ui/cn.js';
import { DecisionIcon, EndIcon, GripIcon, MoreIcon } from '../ui/icons.js';
import { Menu, touchTarget } from '../ui/primitives.js';
import { Connector } from './Connector.js';
import { IssueBadge, useOwnIssues } from './IssueBadge.js';
import { StageCard } from './StageCard.js';
import { useTreeItem } from './useTreeItem.js';

interface SequenceViewProps {
  readonly nodes: Sequence;
  readonly path: SequencePath;
  readonly level: number;
  readonly withinIds: readonly string[];
  /** Inside a branch, the last connector stretches down to the rejoin line. */
  readonly stretchLast?: boolean;
}

/** Renders a sequence as connector, node, connector, ..., connector (no trailing connector after an End). */
export function SequenceView({ nodes, path, level, withinIds, stretchLast = false }: SequenceViewProps) {
  const terminated = isTerminated(nodes);
  return (
    <>
      {nodes.map((node, index) => (
        <Fragment key={node.id}>
          <Connector path={[...path, index]} withinIds={withinIds} />
          <NodeView node={node} path={[...path, index]} level={level} withinIds={withinIds} />
        </Fragment>
      ))}
      {terminated ? null : <Connector path={[...path, nodes.length]} withinIds={withinIds} grow={stretchLast} />}
    </>
  );
}

function NodeView(props: { node: FlowNode; path: NodePath; level: number; withinIds: readonly string[] }) {
  switch (props.node.kind) {
    case 'stage':
      return <StageCard stage={props.node} path={props.path} level={props.level} withinIds={props.withinIds} />;
    case 'decision':
      return <DecisionView decision={props.node} path={props.path} level={props.level} withinIds={props.withinIds} />;
    case 'end':
      return <EndNodeView node={props.node} level={props.level} />;
  }
}

// ---------------------------------------------------------------------------
// End
// ---------------------------------------------------------------------------

function EndNodeView({ node, level }: { node: EndNode; level: number }) {
  const { config } = useEditor();
  const issues = useOwnIssues(node.id);
  const { selected, props } = useTreeItem(node.id, level);
  const draggable = useDraggable({ id: `node:${node.id}`, data: { type: 'node', id: node.id } });
  return (
    <div
      ref={(el) => {
        draggable.setNodeRef(el);
        draggable.setActivatorNodeRef(el);
      }}
      {...props}
      aria-describedby={draggable.attributes['aria-describedby']}
      onKeyDown={splitListeners(draggable.listeners).onKeyDown}
      onPointerDown={splitListeners(draggable.listeners).onPointerDown}
      data-raf-node-kind="end"
      className={cn(
        'raf:inline-flex raf:h-8 raf:cursor-grab raf:touch-none raf:items-center raf:gap-1.5 raf:rounded-full raf:border raf:bg-card raf:ps-2.5 raf:pe-3 raf:text-xs raf:font-semibold raf:text-foreground raf:shadow-card raf:transition-shadow raf:duration-150 raf:outline-none',
        selected ? 'raf:border-primary raf:ring-2 raf:ring-primary/25' : 'raf:border-border',
        draggable.isDragging && 'raf:opacity-40',
        config.classNames.end,
      )}
    >
      <span className="raf:text-danger" aria-hidden="true">
        <EndIcon size={14} />
      </span>
      {config.labels.end}
      <IssueBadge issues={issues} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Decision
// ---------------------------------------------------------------------------

function DecisionView({
  decision,
  path,
  level,
  withinIds,
}: {
  decision: DecisionNode;
  path: NodePath;
  level: number;
  withinIds: readonly string[];
}) {
  const { dispatch, config } = useEditor();
  const { labels, classNames, renderNodeExtras } = config;
  const issues = useOwnIssues(decision.id);
  const { selected, props } = useTreeItem(decision.id, level, { expanded: true });
  const draggable = useDraggable({ id: `node:${decision.id}`, data: { type: 'node', id: decision.id } });
  const name = decision.title || labels.untitled;
  const allEnd = decision.branches.length > 0 && decision.branches.every((b) => isTerminated(b.sequence));
  const inner = [...withinIds, decision.id];
  const hasErrors = issues.some((i) => i.severity === 'error');

  return (
    <div
      ref={(el) => {
        draggable.setNodeRef(el);
        draggable.setActivatorNodeRef(el);
      }}
      {...props}
      aria-describedby={draggable.attributes['aria-describedby']}
      onKeyDown={splitListeners(draggable.listeners).onKeyDown}
      data-raf-node-kind="decision"
      className={cn(
        'raf:flex raf:flex-col raf:items-center raf:outline-none',
        draggable.isDragging && 'raf:opacity-40',
        classNames.decision,
      )}
    >
      <div
        onPointerDown={splitListeners(draggable.listeners).onPointerDown}
        className="raf:group/decision raf:flex raf:cursor-grab raf:touch-none raf:flex-col raf:items-center raf:gap-2 raf:active:cursor-grabbing"
      >
        <span
          aria-hidden="true"
          className={cn(
            'raf-diamond raf:grid raf:place-items-center raf:border raf:shadow-card raf:transition-[box-shadow,border-color] raf:duration-200',
            selected
              ? 'raf:border-primary raf:bg-primary raf:text-primary-foreground raf:ring-4 raf:ring-primary/20'
              : hasErrors
                ? 'raf:border-danger/60 raf:bg-card raf:text-danger'
                : 'raf:border-border raf:bg-card raf:text-primary',
          )}
        >
          <DecisionIcon />
        </span>
        <div
          className={cn(
            'raf:flex raf:max-w-64 raf:items-center raf:gap-1.5 raf:rounded-full raf:border raf:bg-card raf:py-0.5 raf:ps-3 raf:pe-1 raf:shadow-card',
            selected ? 'raf:border-primary' : 'raf:border-border',
          )}
        >
          <span dir="auto" className="raf:truncate raf:text-sm raf:font-semibold">
            {name}
          </span>
          {renderNodeExtras?.(decision)}
          <IssueBadge issues={issues} />
          <Menu
            label={labels.moreActions(name)}
            tooltip={labels.moreActions(name)}
            items={[
              {
                key: 'branch',
                label: labels.addBranch,
                onSelect: () => dispatch({ type: 'addBranch', decisionId: decision.id }),
              },
              {
                key: 'duplicate',
                label: labels.duplicate,
                onSelect: () => dispatch({ type: 'duplicate', id: decision.id }),
              },
              {
                key: 'up',
                label: labels.moveUp,
                onSelect: () => dispatch({ type: 'nudge', id: decision.id, direction: -1 }),
              },
              {
                key: 'down',
                label: labels.moveDown,
                onSelect: () => dispatch({ type: 'nudge', id: decision.id, direction: 1 }),
              },
              'separator',
              {
                key: 'delete',
                label: labels.remove,
                danger: true,
                onSelect: () => dispatch({ type: 'remove', id: decision.id }),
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
                  'raf:inline-flex raf:size-6 raf:items-center raf:justify-center raf:rounded-full raf:text-muted-foreground raf:hover:bg-accent raf:hover:text-foreground',
                  touchTarget,
                )}
              >
                <MoreIcon />
              </button>
            }
          />
        </div>
      </div>
      <div className="raf-line-v raf:h-4" aria-hidden="true" />
      <SortableContext
        id={`branches:${decision.id}`}
        items={decision.branches.map((b) => b.id)}
        strategy={horizontalListSortingStrategy}
      >
        <div role="group" data-all-ended={allEnd ? '' : undefined} className="raf-branches raf:flex raf:items-stretch">
          {decision.branches.map((branch, index) => (
            <BranchColumn
              key={branch.id}
              branch={branch}
              decision={decision}
              index={index}
              decisionPath={path}
              level={level + 1}
              withinIds={inner}
            />
          ))}
        </div>
      </SortableContext>
    </div>
  );
}

function BranchColumn({
  branch,
  decision,
  index,
  decisionPath,
  level,
  withinIds,
}: {
  branch: Branch;
  decision: DecisionNode;
  index: number;
  decisionPath: NodePath;
  level: number;
  withinIds: readonly string[];
}) {
  const { dispatch, config, zoom } = useEditor();
  const { labels, classNames, format } = config;
  const drag = useDragState();
  const issues = useOwnIssues(branch.id);
  const { selected, props } = useTreeItem(branch.id, level, { expanded: branch.sequence.length > 0 });
  const data: DropData = { type: 'branch', id: branch.id, decisionId: decision.id, withinIds };
  const sortable = useSortable({ id: branch.id, data });
  const style: CSSProperties = {
    transform: sortable.transform ? `translate3d(${sortable.transform.x / zoom}px, 0, 0)` : undefined,
    transition: sortable.transition,
  };
  const name = branch.label || labels.untitled;
  const isDefault = branch.condition === null;
  const terminated = isTerminated(branch.sequence);
  const draggingBranch = drag.active?.type === 'branch' && drag.active.id === branch.id;

  return (
    <div
      ref={(el) => {
        sortable.setNodeRef(el);
        sortable.setActivatorNodeRef(el);
      }}
      {...props}
      aria-describedby={sortable.attributes['aria-describedby']}
      aria-posinset={index + 1}
      aria-setsize={decision.branches.length}
      onKeyDown={splitListeners(sortable.listeners).onKeyDown}
      style={style}
      data-raf-branch={branch.id}
      className={cn(
        'raf-branch-col raf:relative raf:flex raf:flex-col raf:items-center raf:px-5 raf:outline-none',
        draggingBranch && 'raf:z-10 raf:opacity-60',
        classNames.branch,
      )}
    >
      <div className="raf-line-v raf:h-5" aria-hidden="true" />
      <div
        onPointerDown={splitListeners(sortable.listeners).onPointerDown}
        className={cn(
          'raf:group/branch raf:flex raf:max-w-60 raf:cursor-grab raf:touch-none raf:items-center raf:gap-1 raf:rounded-full raf:border raf:bg-card raf:py-0.5 raf:ps-1 raf:pe-1 raf:text-xs raf:shadow-card raf:transition-[box-shadow,border-color] raf:duration-150 raf:active:cursor-grabbing',
          isDefault && !selected && 'raf:border-dashed',
          selected ? 'raf:border-primary raf:ring-2 raf:ring-primary/25' : 'raf:border-border',
        )}
      >
        <span aria-hidden="true" className="raf:text-muted-foreground/60">
          <GripIcon size={12} />
        </span>
        <span className="raf:flex raf:min-w-0 raf:flex-col raf:py-0.5 raf:leading-tight">
          <span dir="auto" className="raf:truncate raf:font-semibold">
            {name}
          </span>
          <span
            dir="auto"
            className={cn('raf:truncate', isDefault ? 'raf:text-muted-foreground raf:italic' : 'raf:text-primary')}
          >
            {describeBranch(branch, decision, format)}
          </span>
        </span>
        <IssueBadge issues={issues} />
        <Menu
          label={labels.moreActions(name)}
          tooltip={labels.moreActions(name)}
          items={[
            {
              key: 'default',
              label: labels.makeDefault,
              disabled: isDefault,
              onSelect: () => dispatch({ type: 'setDefaultBranch', id: branch.id }),
            },
            {
              key: 'left',
              label: labels.moveLeft,
              disabled: index === 0,
              onSelect: () => dispatch({ type: 'nudge', id: branch.id, direction: -1 }),
            },
            {
              key: 'right',
              label: labels.moveRight,
              disabled: index === decision.branches.length - 1,
              onSelect: () => dispatch({ type: 'nudge', id: branch.id, direction: 1 }),
            },
            'separator',
            {
              key: 'delete',
              label: labels.remove,
              danger: true,
              onSelect: () => dispatch({ type: 'remove', id: branch.id }),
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
                'raf:inline-flex raf:size-6 raf:shrink-0 raf:items-center raf:justify-center raf:rounded-full raf:text-muted-foreground raf:hover:bg-accent raf:hover:text-foreground',
                touchTarget,
              )}
            >
              <MoreIcon size={14} />
            </button>
          }
        />
      </div>
      <div role="group" className="raf:flex raf:w-full raf:flex-1 raf:flex-col raf:items-center">
        <SequenceView
          nodes={branch.sequence}
          path={[...decisionPath, index]}
          level={level + 1}
          withinIds={withinIds}
          stretchLast
        />
        {terminated ? <div className="raf:flex-1" /> : null}
      </div>
    </div>
  );
}
