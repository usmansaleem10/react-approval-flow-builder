import type { DraggableSyntheticListeners } from '@dnd-kit/core';
import type { KeyboardEventHandler, PointerEventHandler } from 'react';

/**
 * dnd-kit types its listeners as `Function`. The builder attaches the keyboard
 * listener to the tree item and the pointer listener to a visible handle, so it
 * needs them separately and typed.
 */
export function splitListeners(listeners: DraggableSyntheticListeners): {
  onKeyDown: KeyboardEventHandler | undefined;
  onPointerDown: PointerEventHandler | undefined;
} {
  return {
    onKeyDown: listeners?.onKeyDown as KeyboardEventHandler | undefined,
    onPointerDown: listeners?.onPointerDown as PointerEventHandler | undefined,
  };
}
