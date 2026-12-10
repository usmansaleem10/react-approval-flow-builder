import { useDroppable } from '@dnd-kit/core';
import {
  type NodeKind,
  type NodePath,
  canInsertNode,
  createNode,
  isNoopNodeMove,
  locate,
} from '@usmansaleem10/approval-flow-core';

import { useDragState } from '../../dnd/FlowDndProvider.js';
import { type DropData, isCompatible, isInsideDragged } from '../../dnd/resolveDrop.js';
import { useEditor } from '../../state/context.js';
import { cn } from '../ui/cn.js';
import { DecisionIcon, EndIcon, PlusIcon, StageIcon } from '../ui/icons.js';
import { Menu } from '../ui/primitives.js';

const NODE_ICONS: Record<NodeKind, React.ReactNode> = {
  stage: <StageIcon />,
  decision: <DecisionIcon />,
  end: <EndIcon />,
};

export const slotId = (path: NodePath): string => `slot:${path.join('.')}`;

/**
 * A vertical connector between nodes. It is a drop target for nodes and
 * carries a "+" button that inserts a node by click.
 */
export function Connector({
  path,
  withinIds,
  grow = false,
}: {
  path: NodePath;
  withinIds: readonly string[];
  grow?: boolean;
}) {
  const { flow, dispatch, config } = useEditor();
  const { labels, classNames } = config;
  const drag = useDragState();
  const id = slotId(path);
  const data: DropData = { type: 'node-slot', path, withinIds };
  const { setNodeRef } = useDroppable({ id, data });

  const active = drag.active;
  const source = active?.type === 'node' ? locate(flow, active.id) : null;
  // Slots right above or below the dragged node would not move it; don't offer them.
  const noop = source?.kind === 'node' && isNoopNodeMove(source.path, path);
  const relevant = active !== null && isCompatible(active, data) && !isInsideDragged(active, data) && !noop;
  const isOver = drag.overId === id;
  const verdict = isOver ? drag.resolution : null;
  const valid = verdict?.ok === true && verdict.plan.type !== 'noop';
  const invalid = verdict?.ok === false;

  const items = (['stage', 'decision', 'end'] as const).map((kind) => ({
    key: kind,
    label: labels.nodeKind[kind],
    description: labels.nodeDescription[kind],
    icon: NODE_ICONS[kind],
    disabled: !canInsertNode(flow, path, kind).ok,
    onSelect: () => dispatch({ type: 'insertNode', at: path, node: createNode(kind) }),
  }));

  return (
    <div
      ref={setNodeRef}
      data-raf-slot={path.join('.')}
      data-raf-drop-state={invalid ? 'invalid' : valid ? 'valid' : relevant ? 'available' : undefined}
      className={cn(
        'raf:group/slot raf:relative raf:flex raf:w-full raf:min-w-20 raf:justify-center',
        grow ? 'raf:min-h-(--raf-connector-len) raf:flex-1' : 'raf:h-(--raf-connector-len)',
        invalid && 'raf:cursor-not-allowed',
        classNames.connector,
      )}
    >
      <div className="raf-line-v raf:h-full" aria-hidden="true" />
      {relevant ? (
        <div
          aria-hidden="true"
          className={cn(
            'raf:pointer-events-none raf:absolute raf:top-1/2 raf:left-1/2 raf:flex raf:h-6 raf:-translate-x-1/2 raf:-translate-y-1/2 raf:items-center raf:justify-center raf:rounded-full raf:border raf:px-3 raf:text-[11px] raf:font-medium raf:whitespace-nowrap raf:transition-all raf:duration-150',
            valid && 'raf:w-44 raf:border-primary raf:bg-primary raf:text-primary-foreground raf:shadow-pop',
            invalid && 'raf:w-44 raf:border-danger raf:bg-danger/12 raf:text-danger',
            !valid && !invalid && 'raf:w-28 raf:border-dashed raf:border-primary/60 raf:bg-card/90 raf:text-primary',
          )}
        >
          {invalid ? labels.cannotDropHere : labels.dropHere}
        </div>
      ) : active ? null : (
        <Menu
          label={labels.insertHere}
          tooltip={labels.insertHere}
          align="center"
          items={items}
          trigger={
            <button
              type="button"
              tabIndex={-1}
              aria-label={labels.insertHere}
              onClick={(e) => e.stopPropagation()}
              className={cn(
                'raf:absolute raf:top-1/2 raf:left-1/2 raf:inline-flex raf:size-5 raf:-translate-x-1/2 raf:-translate-y-1/2 raf:items-center raf:justify-center raf:rounded-full raf:border raf:border-border raf:bg-card raf:text-muted-foreground raf:shadow-card raf:transition-all raf:duration-150 raf:hover:scale-110 raf:hover:border-primary raf:hover:bg-primary raf:hover:text-primary-foreground raf:data-[state=open]:border-primary raf:data-[state=open]:bg-primary raf:data-[state=open]:text-primary-foreground',
                'raf:coarse:size-8',
                classNames.insertButton,
              )}
            >
              <PlusIcon size={12} />
            </button>
          }
        />
      )}
    </div>
  );
}
