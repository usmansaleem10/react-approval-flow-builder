import {
  type ClientRect,
  type CollisionDetection,
  type DroppableContainer,
  type KeyboardCoordinateGetter,
  closestCenter,
  pointerWithin,
} from '@dnd-kit/core';

import { type DragData, type DropData, isCompatible, isInsideDragged } from './resolveDrop.js';

const dragOf = (data: unknown): DragData | null =>
  data && typeof data === 'object' && 'type' in data ? (data as DragData) : null;
const dropOf = (container: DroppableContainer): DropData | null => {
  const data = container.data.current;
  return data && typeof data === 'object' && 'withinIds' in data ? (data as DropData) : null;
};

const area = (rect: ClientRect | undefined): number => (rect ? rect.width * rect.height : Number.POSITIVE_INFINITY);

/**
 * Collision strategy:
 * - Pointer: the most specific (smallest) target under the pointer. Incompatible
 *   targets are kept so the UI can show "not allowed" over them; branches only
 *   ever collide with sibling branches.
 * - Keyboard: the closest compatible target by centre distance.
 * Targets inside the dragged node are ignored in both modes.
 */
export const flowCollisionDetection: CollisionDetection = (args) => {
  const drag = dragOf(args.active.data.current);
  if (!drag) return [];
  const keyboard = args.pointerCoordinates === null;
  const usable = args.droppableContainers.filter((container) => {
    if (container.id === args.active.id && drag.type !== 'step' && drag.type !== 'branch') return false;
    const drop = dropOf(container);
    if (!drop || isInsideDragged(drag, drop)) return false;
    if (keyboard || drag.type === 'branch' || drop.type === 'branch') return isCompatible(drag, drop);
    return true;
  });
  if (keyboard) return closestCenter({ ...args, droppableContainers: usable });
  const hits = pointerWithin({ ...args, droppableContainers: usable });
  return [...hits].sort((a, b) => area(args.droppableRects.get(a.id)) - area(args.droppableRects.get(b.id)));
};

const DIRECTIONS = ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'] as const;
type Direction = (typeof DIRECTIONS)[number];

const isDirection = (code: string): code is Direction => (DIRECTIONS as readonly string[]).includes(code);

/**
 * Keyboard dragging: each arrow press jumps to the nearest compatible target in
 * that direction (connectors for nodes, stages and rows for steps, sibling
 * branches for branches). In RTL, Left and Right are mirrored by the browser
 * layout itself, so "right" always means "visually right".
 */
export const flowKeyboardCoordinates: KeyboardCoordinateGetter = (event, { context }) => {
  if (!isDirection(event.code)) return undefined;
  event.preventDefault();
  const { active, collisionRect, droppableRects, droppableContainers, over } = context;
  const drag = dragOf(active?.data.current);
  if (!active || !collisionRect || !drag) return undefined;

  const cx = collisionRect.left + collisionRect.width / 2;
  const cy = collisionRect.top + collisionRect.height / 2;
  let best: { rect: ClientRect; score: number } | null = null;

  for (const container of droppableContainers.getEnabled()) {
    const drop = dropOf(container);
    const rect = droppableRects.get(container.id);
    if (!drop || !rect || container.id === over?.id) continue;
    if (!isCompatible(drag, drop) || isInsideDragged(drag, drop)) continue;
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const dx = x - cx;
    const dy = y - cy;
    const inDirection =
      (event.code === 'ArrowDown' && dy > 1) ||
      (event.code === 'ArrowUp' && dy < -1) ||
      (event.code === 'ArrowRight' && dx > 1) ||
      (event.code === 'ArrowLeft' && dx < -1);
    if (!inDirection) continue;
    const vertical = event.code === 'ArrowDown' || event.code === 'ArrowUp';
    // Favour targets along the axis of travel.
    const score = vertical ? Math.abs(dy) + Math.abs(dx) * 2 : Math.abs(dx) + Math.abs(dy) * 2;
    if (!best || score < best.score) best = { rect, score };
  }
  if (!best) return undefined;
  return {
    x: best.rect.left + best.rect.width / 2 - collisionRect.width / 2,
    y: best.rect.top + best.rect.height / 2 - collisionRect.height / 2,
  };
};
