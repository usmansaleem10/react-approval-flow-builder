import { useDraggable } from '@dnd-kit/core';
import { type NodeKind, createNode } from '@usmansaleem10/approval-flow-core';
import type { ReactNode } from 'react';

import { useDragState } from '../dnd/FlowDndProvider.js';
import type { DragData } from '../dnd/resolveDrop.js';
import { useEditor } from '../state/context.js';
import { nodeInsertionPoint, stepInsertionPoint } from '../state/treeOrder.js';
import { STEP_TONES } from './canvas/StepRow.js';
import { cn } from './ui/cn.js';
import { DecisionIcon, EndIcon, StageIcon } from './ui/icons.js';

const NODE_ITEMS: { kind: NodeKind; icon: ReactNode; tone: string }[] = [
  { kind: 'stage', icon: <StageIcon />, tone: 'raf:bg-primary/10 raf:text-primary' },
  { kind: 'decision', icon: <DecisionIcon />, tone: 'raf:bg-accent raf:text-accent-foreground' },
  { kind: 'end', icon: <EndIcon />, tone: 'raf:bg-danger/10 raf:text-danger' },
];

/**
 * The palette of building blocks. Each item can be dragged onto the canvas, or
 * activated (click, Enter) to insert after the current selection.
 */
export function Palette() {
  const { flow, state, dispatch, config, announce } = useEditor();
  const { labels, registry, classNames } = config;

  const insertNode = (kind: NodeKind) => {
    const at = nodeInsertionPoint(flow, state.selectedId, kind);
    if (!at) {
      announce(labels.announceNotAllowed(labels.pathAlreadyEnds));
      return;
    }
    dispatch({ type: 'insertNode', at, node: createNode(kind) });
  };

  const insertStep = (key: string) => {
    const kind = registry.byKey(key);
    if (!kind) return;
    const target = stepInsertionPoint(flow, state.selectedId);
    if (!target) return;
    if (target.type === 'step') dispatch({ type: 'insertStep', at: target.at, step: kind.create() });
    else dispatch({ type: 'insertStageWithStep', at: target.at, step: kind.create(), title: labels.nodeKind.stage });
  };

  return (
    <aside
      aria-label={labels.palette}
      className={cn(
        'raf:flex raf:w-60 raf:shrink-0 raf:flex-col raf:gap-4 raf:overflow-y-auto raf:border-e raf:border-border raf:bg-background raf:p-3',
        classNames.palette,
      )}
    >
      <p className="raf:text-xs raf:text-muted-foreground">{labels.paletteHint}</p>
      <section className="raf:flex raf:flex-col raf:gap-1" aria-labelledby="raf-palette-nodes">
        <h2
          id="raf-palette-nodes"
          className="raf:px-1 raf:text-[11px] raf:font-semibold raf:tracking-wide raf:text-muted-foreground raf:uppercase"
        >
          {labels.paletteNodes}
        </h2>
        {NODE_ITEMS.map((item) => (
          <PaletteItem
            key={item.kind}
            id={`palette:${item.kind}`}
            data={{ type: 'palette-node', kind: item.kind }}
            label={labels.nodeKind[item.kind]}
            description={labels.nodeDescription[item.kind]}
            icon={item.icon}
            tone={item.tone}
            onActivate={() => insertNode(item.kind)}
          />
        ))}
      </section>
      <section className="raf:flex raf:flex-col raf:gap-1" aria-labelledby="raf-palette-steps">
        <h2
          id="raf-palette-steps"
          className="raf:px-1 raf:text-[11px] raf:font-semibold raf:tracking-wide raf:text-muted-foreground raf:uppercase"
        >
          {labels.paletteSteps}
        </h2>
        {registry.list.map((kind) => (
          <PaletteItem
            key={kind.key}
            id={`palette:${kind.key}`}
            data={{ type: 'palette-step', stepKey: kind.key }}
            label={kind.label}
            description={kind.description}
            icon={kind.icon}
            tone={STEP_TONES[kind.key.startsWith('custom:') ? 'custom' : kind.key] ?? ''}
            onActivate={() => insertStep(kind.key)}
          />
        ))}
      </section>
    </aside>
  );
}

function PaletteItem({
  id,
  data,
  label,
  description,
  icon,
  tone,
  onActivate,
}: {
  id: string;
  data: DragData;
  label: string;
  description: string;
  icon: ReactNode;
  tone: string;
  onActivate: () => void;
}) {
  const { config } = useEditor();
  const drag = useDragState();
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id, data });
  return (
    <button
      ref={setNodeRef}
      type="button"
      aria-describedby={attributes['aria-describedby']}
      data-raf-palette-item={id.slice('palette:'.length)}
      {...listeners}
      onClick={() => {
        // The click that ends a drag must not also insert.
        if (Date.now() - drag.lastDropAt.current < 250) return;
        onActivate();
      }}
      className={cn(
        'raf:group/item raf:flex raf:w-full raf:cursor-grab raf:touch-none raf:items-start raf:gap-2.5 raf:rounded-lg raf:border raf:border-transparent raf:p-2 raf:text-start raf:transition-[background-color,border-color,box-shadow] raf:duration-150 raf:hover:border-border raf:hover:bg-card raf:hover:shadow-card raf:active:cursor-grabbing',
        'raf:outline-none raf:focus-visible:border-ring raf:focus-visible:ring-2 raf:focus-visible:ring-ring/30',
        'raf:coarse:min-h-11',
        isDragging && 'raf:opacity-50',
        config.classNames.paletteItem,
      )}
    >
      <span
        aria-hidden="true"
        className={cn('raf:grid raf:size-7 raf:shrink-0 raf:place-items-center raf:rounded-md', tone)}
      >
        {icon}
      </span>
      <span className="raf:flex raf:min-w-0 raf:flex-col raf:gap-0.5">
        <span className="raf:text-sm raf:font-medium">{label}</span>
        <span className="raf:text-xs raf:leading-snug raf:text-muted-foreground">{description}</span>
      </span>
    </button>
  );
}
