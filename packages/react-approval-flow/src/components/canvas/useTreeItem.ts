import type { FocusEvent, MouseEvent } from 'react';

import { itemName } from '../../state/describe.js';
import { useEditor } from '../../state/context.js';
import { useRovingTarget } from './rovingContext.js';

/** Common ARIA and selection props for every tree item (node, step, branch). */
export function useTreeItem(id: string, level: number, options: { expanded?: boolean } = {}) {
  const { state, flow, dispatch, config } = useEditor();
  const tabStopId = useRovingTarget();
  const selected = state.selectedId === id;
  return {
    selected,
    props: {
      role: 'treeitem',
      id: `raf-item-${id}`,
      'data-raf-item': id,
      'aria-level': level,
      'aria-selected': selected,
      'aria-label': itemName(flow, id, config.labels, config.registry),
      ...(options.expanded === undefined ? {} : { 'aria-expanded': options.expanded }),
      tabIndex: tabStopId === id ? 0 : -1,
      onClick: (event: MouseEvent) => {
        event.stopPropagation();
        if (!selected) dispatch({ type: 'select', id });
      },
      onFocus: (event: FocusEvent) => {
        if (event.target === event.currentTarget && !selected) dispatch({ type: 'select', id });
      },
    } as const,
  };
}
