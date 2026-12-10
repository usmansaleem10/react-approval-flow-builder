export { FlowBuilder, type FlowBuilderHandle, type FlowBuilderProps } from './components/FlowBuilder.js';
export type { FlowBuilderSuggestions } from './components/inspector/StepForms.js';
export type { FlowBuilderClassNames } from './state/context.js';

export { type FlowBuilderLabels, defaultLabels } from './i18n/labels.js';

export {
  type CustomStepKindOptions,
  type StepInspectorProps,
  type StepKindDefinition,
  type StepKindRegistry,
  builtInStepKinds,
  createStepKindRegistry,
  defineCustomStepKind,
  stepKey,
} from './registry/stepKinds.js';

export { ApprovalFlowThemeProvider, type ThemeSettings } from './theme/ThemeProvider.js';
export {
  type ApprovalFlowTheme,
  type ColorScheme,
  type Density,
  THEME_TOKENS,
  type ThemeToken,
  darkTheme,
  lightTheme,
  themeToStyle,
} from './theme/tokens.js';

export { type EditorAction, type EditorState, createEditorState, editorReducer, nudge } from './state/editorReducer.js';
export { type History, canRedo, canUndo, createHistory, push, redo, undo } from './state/history.js';
export {
  type DragData,
  type DropData,
  type DropPlan,
  type DropRejection,
  type DropResolution,
  resolveDrop,
} from './dnd/resolveDrop.js';

/** The framework-free model is re-exported for convenience. */
export * from '@usmansaleem10/approval-flow-core';
