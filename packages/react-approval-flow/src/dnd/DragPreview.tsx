import { locate } from '@usmansaleem10/approval-flow-core';
import type { ReactNode } from 'react';

import { STEP_TONES } from '../components/canvas/StepRow.js';
import { cn } from '../components/ui/cn.js';
import { AlertIcon, DecisionIcon, EndIcon, GripIcon, StageIcon } from '../components/ui/icons.js';
import { useEditor } from '../state/context.js';
import type { DragData, DropResolution } from './resolveDrop.js';

/** The floating card that follows the pointer while dragging. Rendered outside the zoomed canvas. */
export function DragPreview({ drag, resolution }: { drag: DragData; resolution: DropResolution | null }) {
  const { flow, config } = useEditor();
  const { labels, registry } = config;
  const rejected = resolution?.ok === false;

  let icon: ReactNode = <StageIcon />;
  let tone = 'raf:bg-primary/10 raf:text-primary';
  let title: string = labels.untitled;
  let subtitle = '';

  if (drag.type === 'palette-node') {
    icon = drag.kind === 'decision' ? <DecisionIcon /> : drag.kind === 'end' ? <EndIcon /> : <StageIcon />;
    tone = drag.kind === 'end' ? 'raf:bg-danger/10 raf:text-danger' : tone;
    title = labels.nodeKind[drag.kind];
    subtitle = labels.nodeDescription[drag.kind];
  } else if (drag.type === 'palette-step') {
    const kind = registry.byKey(drag.stepKey);
    icon = kind?.icon;
    tone = STEP_TONES[drag.stepKey.startsWith('custom:') ? 'custom' : drag.stepKey] ?? tone;
    title = kind?.label ?? labels.untitled;
    subtitle = kind?.description ?? '';
  } else {
    const loc = locate(flow, drag.id);
    if (loc?.kind === 'step') {
      const kind = registry.get(loc.step);
      icon = kind.icon;
      tone = STEP_TONES[loc.step.kind] ?? tone;
      title = loc.step.caption || labels.untitled;
      subtitle = kind.label;
    } else if (loc?.kind === 'node') {
      if (loc.node.kind === 'stage') {
        title = loc.node.title || labels.untitled;
        subtitle = labels.stepCount(loc.node.steps.length);
      } else if (loc.node.kind === 'decision') {
        icon = <DecisionIcon />;
        title = loc.node.title || labels.untitled;
        subtitle = `${loc.node.branches.length} ${labels.branches.toLowerCase()}`;
      } else {
        icon = <EndIcon />;
        tone = 'raf:bg-danger/10 raf:text-danger';
        title = labels.end;
      }
    } else if (loc?.kind === 'branch') {
      icon = <DecisionIcon />;
      title = loc.branch.label || labels.untitled;
      subtitle = labels.nodeKind.decision;
    }
  }

  return (
    <div
      data-raf-drag-preview={rejected ? 'rejected' : 'ok'}
      className={cn(
        'raf:flex raf:w-60 raf:cursor-grabbing raf:items-center raf:gap-2.5 raf:rounded-xl raf:border raf:bg-card raf:p-2.5 raf:text-card-foreground raf:shadow-pop raf:transition-[border-color,transform] raf:duration-150',
        'raf:rotate-[-1.5deg]',
        rejected ? 'raf:cursor-not-allowed raf:border-danger' : 'raf:border-primary/60',
      )}
    >
      <span className="raf:text-muted-foreground/70" aria-hidden="true">
        <GripIcon size={14} />
      </span>
      <span
        aria-hidden="true"
        className={cn('raf:grid raf:size-7 raf:shrink-0 raf:place-items-center raf:rounded-md', tone)}
      >
        {icon}
      </span>
      <span className="raf:flex raf:min-w-0 raf:flex-col">
        <span className="raf:truncate raf:text-sm raf:font-semibold">{title}</span>
        {rejected ? (
          <span className="raf:flex raf:items-center raf:gap-1 raf:text-xs raf:text-danger">
            <AlertIcon size={12} />
            {labels.dropRejected[resolution.reason]}
          </span>
        ) : (
          <span className="raf:truncate raf:text-xs raf:text-muted-foreground">{subtitle}</span>
        )}
      </span>
    </div>
  );
}
