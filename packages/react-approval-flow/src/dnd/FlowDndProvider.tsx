import {
  type Announcements,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  type ScreenReaderInstructions,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { createNode } from '@usmansaleem10/approval-flow-core';
import {
  type ReactNode,
  type RefObject,
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { dragName, dropName } from '../state/describe.js';
import { useEditor } from '../state/context.js';
import type { EditorAction } from '../state/editorReducer.js';
import { flowCollisionDetection, flowKeyboardCoordinates } from './collision.js';
import { DragPreview } from './DragPreview.js';
import { type DragData, type DropData, type DropPlan, type DropResolution, resolveDrop } from './resolveDrop.js';

export interface DragState {
  readonly active: DragData | null;
  readonly overId: string | null;
  readonly resolution: DropResolution | null;
  /** Timestamp of the last drop, so click handlers can ignore the click that ends a drag. */
  readonly lastDropAt: RefObject<number>;
}

const DragStateContext = createContext<DragState | null>(null);

export function useDragState(): DragState {
  const value = useContext(DragStateContext);
  if (!value) throw new Error('useDragState must be used inside <FlowDndProvider>');
  return value;
}

const asDrag = (data: unknown): DragData | null =>
  data && typeof data === 'object' && 'type' in data ? (data as DragData) : null;
const asDrop = (data: unknown): DropData | null =>
  data && typeof data === 'object' && 'withinIds' in data ? (data as DropData) : null;

type Rect = { top: number; height: number } | null | undefined;
const placementOf = (active: Rect, over: Rect): 'before' | 'after' =>
  active && over && active.top + active.height / 2 > over.top + over.height / 2 ? 'after' : 'before';

export function FlowDndProvider({ children }: { readonly children: ReactNode }) {
  const { flow, dispatch, config } = useEditor();
  const { labels, registry } = config;
  const [active, setActive] = useState<DragData | null>(null);
  const [over, setOver] = useState<{ id: string; resolution: DropResolution } | null>(null);
  const lastDropAt = useRef(0);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: flowKeyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] },
    }),
  );

  // Drag callbacks and announcements read the latest flow without re-creating sensors.
  const flowRef = useRef(flow);
  useLayoutEffect(() => {
    flowRef.current = flow;
  }, [flow]);

  const resolve = (event: DragOverEvent | DragEndEvent): DropResolution | null => {
    const drag = asDrag(event.active.data.current);
    const drop = asDrop(event.over?.data.current);
    if (!drag || !drop || !event.over) return null;
    return resolveDrop(flowRef.current, drag, drop, placementOf(event.active.rect.current.translated, event.over.rect));
  };

  const setCursor = (value: string) => {
    if (typeof document !== 'undefined') document.body.style.cursor = value;
  };

  const actionFor = (plan: DropPlan): EditorAction | null => {
    switch (plan.type) {
      case 'insertNode':
        return { type: 'insertNode', at: plan.at, node: createNode(plan.kind) };
      case 'insertStep': {
        const kind = registry.byKey(plan.stepKey);
        return kind ? { type: 'insertStep', at: plan.at, step: kind.create() } : null;
      }
      case 'moveNode':
        return { type: 'moveNode', id: plan.id, to: plan.to };
      case 'moveStep':
        return { type: 'moveStep', id: plan.id, to: plan.to };
      case 'moveBranch':
        return { type: 'moveBranch', id: plan.id, to: plan.to };
      case 'noop':
        return null;
    }
  };

  const onDragStart = (event: DragStartEvent) => {
    setActive(asDrag(event.active.data.current));
    setOver(null);
    setCursor('grabbing');
  };

  const onDragOver = (event: DragOverEvent) => {
    const resolution = resolve(event);
    setOver(event.over && resolution ? { id: String(event.over.id), resolution } : null);
    setCursor(resolution && !resolution.ok ? 'not-allowed' : 'grabbing');
  };

  const onDragMove = (event: DragOverEvent) => {
    // Placement (before/after a row) can change without `over` changing.
    if (!event.over) return;
    const resolution = resolve(event);
    if (!resolution) return;
    setOver((current) => {
      if (current?.id === String(event.over?.id) && JSON.stringify(current.resolution) === JSON.stringify(resolution)) {
        return current;
      }
      return { id: String(event.over?.id), resolution };
    });
  };

  const finish = () => {
    setActive(null);
    setOver(null);
    setCursor('');
    lastDropAt.current = Date.now();
  };

  const onDragEnd = (event: DragEndEvent) => {
    const resolution = resolve(event);
    finish();
    if (!resolution?.ok) return;
    const action = actionFor(resolution.plan);
    if (action) dispatch(action);
  };

  const announcements: Announcements = useMemo(() => {
    const name = (data: unknown) => {
      const drag = asDrag(data);
      return drag ? dragName(flowRef.current, drag, labels, registry) : labels.untitled;
    };
    const target = (data: unknown) => {
      const drop = asDrop(data);
      return drop ? dropName(flowRef.current, drop, labels, registry) : '';
    };
    const verdict = (activeData: unknown, overData: unknown, text: string) => {
      const drag = asDrag(activeData);
      const drop = asDrop(overData);
      if (!drag || !drop) return text;
      const resolution = resolveDrop(flowRef.current, drag, drop);
      return resolution.ok ? text : labels.announceNotAllowed(labels.dropRejected[resolution.reason]);
    };
    return {
      onDragStart: ({ active: a }) => labels.announcePickUp(name(a.data.current)),
      onDragOver: ({ active: a, over: o }) =>
        o
          ? verdict(a.data.current, o.data.current, labels.announceOver(name(a.data.current), target(o.data.current)))
          : undefined,
      onDragEnd: ({ active: a, over: o }) =>
        o
          ? verdict(
              a.data.current,
              o.data.current,
              labels.announceDrop(name(a.data.current), `on ${target(o.data.current)}`),
            )
          : labels.announceCancel(name(a.data.current)),
      onDragCancel: ({ active: a }) => labels.announceCancel(name(a.data.current)),
    };
  }, [labels, registry]);

  const instructions: ScreenReaderInstructions = useMemo(() => ({ draggable: labels.dragInstructions }), [labels]);

  const state = useMemo<DragState>(
    () => ({ active, overId: over?.id ?? null, resolution: over?.resolution ?? null, lastDropAt }),
    [active, over],
  );

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={flowCollisionDetection}
      accessibility={{ announcements, screenReaderInstructions: instructions }}
      autoScroll={{ threshold: { x: 0.12, y: 0.12 }, acceleration: 12 }}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragMove={onDragMove}
      onDragEnd={onDragEnd}
      onDragCancel={finish}
    >
      <DragStateContext value={state}>
        {children}
        <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' }}>
          {active ? <DragPreview drag={active} resolution={over?.resolution ?? null} /> : null}
        </DragOverlay>
      </DragStateContext>
    </DndContext>
  );
}
