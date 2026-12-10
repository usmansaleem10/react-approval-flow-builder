import { isTerminated, locate } from '@usmansaleem10/approval-flow-core';
import { type KeyboardEvent, type RefObject, useEffect, useMemo, useRef } from 'react';

import { useDragState } from '../../dnd/FlowDndProvider.js';
import { useEditor } from '../../state/context.js';
import { type NavigationKey, flattenTree, navigate } from '../../state/treeOrder.js';
import { cn } from '../ui/cn.js';
import { EndIcon, StartIcon } from '../ui/icons.js';
import { RovingContext } from './rovingContext.js';
import { SequenceView } from './SequenceView.js';

export interface CanvasProps {
  readonly scrollRef: RefObject<HTMLDivElement | null>;
  readonly contentRef: RefObject<HTMLDivElement | null>;
}

const isEditable = (el: EventTarget | null): boolean =>
  el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

/**
 * The flow canvas: a hand-laid-out vertical tree inside a scrollable, zoomable
 * viewport, exposed to assistive technology as an ARIA tree with a roving tab stop.
 */
export function Canvas({ scrollRef, contentRef }: CanvasProps) {
  const { flow, state, dispatch, config, zoom, focusInspector, announce } = useEditor();
  const { labels, classNames, dir } = config;
  const drag = useDragState();
  const treeRef = useRef<HTMLDivElement>(null);
  const entries = useMemo(() => flattenTree(flow), [flow]);
  const selectedId = state.selectedId;
  const tabStop = selectedId && entries.some((e) => e.id === selectedId) ? selectedId : (entries[0]?.id ?? null);

  // Set by keyboard actions that re-render or remove the focused item, so focus is restored afterwards.
  const restoreFocus = useRef(false);

  // Keep keyboard focus on the selected item while the tree has focus, and keep it in view.
  useEffect(() => {
    const keepFocus = restoreFocus.current;
    restoreFocus.current = false;
    if (!selectedId) return;
    const el = treeRef.current?.querySelector<HTMLElement>(`[data-raf-item="${CSS.escape(selectedId)}"]`);
    if (!el) return;
    if ((keepFocus || treeRef.current?.contains(document.activeElement)) && document.activeElement !== el) {
      el.focus({ preventScroll: true });
    }
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selectedId, flow]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (drag.active || isEditable(event.target)) return;
    const target = event.target as HTMLElement;
    const itemId = target.getAttribute('data-raf-item');
    if (!itemId) return;
    const forward = dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    const backward = dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
    const loc = locate(flow, itemId);

    if (
      event.altKey &&
      (event.key === 'ArrowUp' || event.key === 'ArrowDown' || event.key === forward || event.key === backward)
    ) {
      const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown';
      if (loc?.kind === 'branch' ? vertical : !vertical) return;
      event.preventDefault();
      const direction = event.key === 'ArrowUp' || event.key === backward ? -1 : 1;
      restoreFocus.current = true;
      dispatch({ type: 'nudge', id: itemId, direction });
      return;
    }

    const keyMap: Record<string, NavigationKey | undefined> = {
      ArrowDown: 'next',
      ArrowUp: 'previous',
      [forward]: 'firstChild',
      [backward]: 'parent',
      Home: 'first',
      End: 'last',
    };
    const nav = keyMap[event.key];
    if (nav && !event.altKey && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      const next = navigate(entries, itemId, nav);
      if (next) dispatch({ type: 'select', id: next });
      return;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      restoreFocus.current = true;
      dispatch({ type: 'remove', id: itemId });
      announce(labels.announceRemoved(target.getAttribute('aria-label') ?? labels.untitled));
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      focusInspector();
    }
  };

  const terminated = isTerminated(flow.nodes);

  return (
    <div
      ref={scrollRef}
      role="region"
      aria-label={labels.canvas}
      data-raf-canvas=""
      onClick={() => dispatch({ type: 'select', id: null })}
      className={cn(
        'raf-canvas-grid raf:relative raf:min-h-0 raf:min-w-0 raf:flex-1 raf:overflow-auto',
        classNames.canvas,
      )}
    >
      <div
        ref={contentRef}
        style={{ zoom }}
        className="raf:mx-auto raf:flex raf:w-max raf:min-w-full raf:justify-center raf:px-12 raf:py-10"
      >
        <RovingContext value={tabStop}>
          <div
            ref={treeRef}
            role="tree"
            aria-label={labels.canvas}
            data-raf-tree=""
            onKeyDown={onKeyDown}
            className="raf:flex raf:flex-col raf:items-center"
          >
            <div
              aria-hidden="true"
              className="raf:inline-flex raf:h-8 raf:items-center raf:gap-1.5 raf:rounded-full raf:bg-success/12 raf:ps-2.5 raf:pe-3.5 raf:text-xs raf:font-semibold raf:text-success raf:ring-1 raf:ring-success/25"
            >
              <StartIcon size={14} />
              {labels.start}
            </div>
            <SequenceView nodes={flow.nodes} path={[]} level={1} withinIds={[]} />
            {terminated ? null : (
              <div
                aria-hidden="true"
                className="raf:inline-flex raf:h-8 raf:items-center raf:gap-1.5 raf:rounded-full raf:border raf:border-border raf:bg-muted raf:ps-2.5 raf:pe-3.5 raf:text-xs raf:font-semibold raf:text-muted-foreground"
              >
                <EndIcon size={14} />
                {labels.end}
              </div>
            )}
          </div>
        </RovingContext>
      </div>
    </div>
  );
}
