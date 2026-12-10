import { createContext, useContext } from 'react';

/** Id of the single tree item that is in the tab order (roving tabindex). */
export const RovingContext = createContext<string | null>(null);

export function useRovingTarget(): string | null {
  return useContext(RovingContext);
}
