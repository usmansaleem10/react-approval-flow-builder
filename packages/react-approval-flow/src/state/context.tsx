import type { Flow, FlowNode, FormatOptions, ValidationIssue } from '@usmansaleem10/approval-flow-core';
import { type Dispatch, type ReactNode, createContext, useContext } from 'react';

import type { FlowBuilderSuggestions } from '../components/inspector/StepForms.js';
import type { FlowBuilderLabels } from '../i18n/labels.js';
import type { StepKindRegistry } from '../registry/stepKinds.js';
import type { EditorAction, EditorState } from './editorReducer.js';

/** Class name overrides for the builder's parts. */
export interface FlowBuilderClassNames {
  readonly root?: string;
  readonly toolbar?: string;
  readonly palette?: string;
  readonly paletteItem?: string;
  readonly canvas?: string;
  readonly stage?: string;
  readonly step?: string;
  readonly decision?: string;
  readonly branch?: string;
  readonly connector?: string;
  readonly insertButton?: string;
  readonly end?: string;
  readonly inspector?: string;
  readonly dialog?: string;
}

export interface EditorConfig {
  readonly labels: FlowBuilderLabels;
  readonly registry: StepKindRegistry;
  readonly format: FormatOptions;
  readonly classNames: FlowBuilderClassNames;
  readonly dir: 'ltr' | 'rtl';
  /** Extra content rendered in stage headers and under decision titles. */
  readonly renderNodeExtras?: ((node: FlowNode) => ReactNode) | undefined;
  /** Where popovers, menus and dialogs render: inside the themed root. */
  readonly portalContainer: HTMLElement | null;
  readonly suggestions: FlowBuilderSuggestions;
}

export interface EditorContextValue {
  readonly state: EditorState;
  readonly flow: Flow;
  readonly dispatch: Dispatch<EditorAction>;
  readonly issues: readonly ValidationIssue[];
  /** Issues keyed by target id and by enclosing node id. */
  readonly issuesById: ReadonlyMap<string, readonly ValidationIssue[]>;
  readonly announce: (message: string) => void;
  readonly config: EditorConfig;
  readonly zoom: number;
  /** Moves focus into the inspector (Enter on a selected item). */
  readonly focusInspector: () => void;
}

const EditorContext = createContext<EditorContextValue | null>(null);

export const EditorProvider = EditorContext;

export function useEditor(): EditorContextValue {
  const value = useContext(EditorContext);
  if (!value) throw new Error('useEditor must be used inside <FlowBuilder>');
  return value;
}

export function useConfig(): EditorConfig {
  return useEditor().config;
}
