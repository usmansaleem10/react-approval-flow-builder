import { type Flow, getSequence, indexOf, locate, sequenceOf } from '@usmansaleem10/approval-flow-core';

import type { DragData, DropData } from '../dnd/resolveDrop.js';
import type { FlowBuilderLabels } from '../i18n/labels.js';
import type { StepKindRegistry } from '../registry/stepKinds.js';

/** A short spoken/visible name for any item, e.g. `stage "Finance"`. */
export function itemName(flow: Flow, id: string, labels: FlowBuilderLabels, registry: StepKindRegistry): string {
  const loc = locate(flow, id);
  if (!loc) return labels.untitled;
  switch (loc.kind) {
    case 'node':
      if (loc.node.kind === 'end') return labels.end;
      return `${labels.nodeKind[loc.node.kind]} "${loc.node.title || labels.untitled}"`;
    case 'step':
      return `${registry.get(loc.step).label} "${loc.step.caption || labels.untitled}"`;
    case 'branch':
      return `branch "${loc.branch.label || labels.untitled}"`;
  }
}

export function dragName(flow: Flow, drag: DragData, labels: FlowBuilderLabels, registry: StepKindRegistry): string {
  switch (drag.type) {
    case 'palette-node':
      return `new ${labels.nodeKind[drag.kind]}`;
    case 'palette-step':
      return `new ${registry.byKey(drag.stepKey)?.label ?? 'step'}`;
    default:
      return itemName(flow, drag.id, labels, registry);
  }
}

/** Where a drop target is, in words: `after stage "Intake"`, `into stage "Finance"`. */
export function dropName(flow: Flow, drop: DropData, labels: FlowBuilderLabels, registry: StepKindRegistry): string {
  switch (drop.type) {
    case 'node-slot': {
      let seq;
      try {
        seq = getSequence(flow, sequenceOf(drop.path));
      } catch {
        return 'a connector';
      }
      const index = indexOf(drop.path);
      const before = seq[index - 1];
      const after = seq[index];
      const where = drop.path.length > 1 ? ' in this branch' : '';
      if (before) return `the connector after ${itemName(flow, before.id, labels, registry)}${where}`;
      if (after) return `the connector before ${itemName(flow, after.id, labels, registry)}${where}`;
      return `the empty connector${where}`;
    }
    case 'stage':
      return `the end of ${itemName(flow, drop.stageId, labels, registry)}`;
    case 'step':
      return `${itemName(flow, drop.id, labels, registry)} in ${itemName(flow, drop.stageId, labels, registry)}`;
    case 'branch':
      return `the position of ${itemName(flow, drop.id, labels, registry)}`;
  }
}
