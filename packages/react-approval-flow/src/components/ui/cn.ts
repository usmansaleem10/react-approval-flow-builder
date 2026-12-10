import { type ClassValue, clsx } from 'clsx';

/** Joins class names. Kept tiny on purpose: no tailwind-merge, components avoid conflicting utilities. */
export function cn(...values: ClassValue[]): string {
  return clsx(values);
}
