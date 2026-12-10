import { type Flow, type FlowNode, createEmptyFlow, issuesByNode, validate } from '@usmansaleem10/approval-flow-core';
import { Tooltip } from 'radix-ui';
import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  useCallback,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';

import { FlowDndProvider } from '../dnd/FlowDndProvider.js';
import { type FlowBuilderLabels, mergeLabels } from '../i18n/labels.js';
import { type StepKindDefinition, createStepKindRegistry } from '../registry/stepKinds.js';
import { type EditorConfig, EditorProvider, type FlowBuilderClassNames } from '../state/context.js';
import { createEditorState, editorReducer } from '../state/editorReducer.js';
import { canRedo, canUndo } from '../state/history.js';
import { type ThemeSettings, useResolvedScheme, useThemeSettings } from '../theme/ThemeProvider.js';
import { themeToStyle } from '../theme/tokens.js';
import { Canvas } from './canvas/Canvas.js';
import type { FlowBuilderSuggestions } from './inspector/StepForms.js';
import { Inspector } from './inspector/Inspector.js';
import { Palette } from './Palette.js';
import { Toolbar, ZOOM_MAX, ZOOM_MIN } from './Toolbar.js';
import { cn } from './ui/cn.js';

/** Imperative API, for hosts that load or read flows outside of `onChange`. */
export interface FlowBuilderHandle {
  /** The current flow. */
  getFlow: () => Flow;
  /** Replaces the flow as one undoable change. */
  setFlow: (flow: Flow) => void;
  undo: () => void;
  redo: () => void;
}

export interface FlowBuilderProps extends ThemeSettings {
  /** The flow to start with. The builder owns the state afterwards; listen with `onChange`. */
  readonly defaultFlow?: Flow;
  /** Called with the new flow after every change (including undo and redo). */
  readonly onChange?: (flow: Flow) => void;
  /** Extra or overriding step kinds (see `defineCustomStepKind`). */
  readonly stepKinds?: readonly StepKindDefinition[];
  /** Partial string overrides; everything else stays English. */
  readonly labels?: Partial<FlowBuilderLabels>;
  /** ISO 4217 code used for amounts. Default `EUR`. */
  readonly currency?: string;
  /** BCP 47 locale for number formatting. Default `en`. */
  readonly locale?: string;
  readonly dir?: 'ltr' | 'rtl';
  readonly classNames?: FlowBuilderClassNames;
  /** Autocomplete values for approver refs, editable fields, recipients and actions. */
  readonly suggestions?: FlowBuilderSuggestions;
  /** Extra content inside stage headers and decision labels (badges, avatars...). */
  readonly renderNodeExtras?: (node: FlowNode) => ReactNode;
  /** Content at the end of the toolbar. */
  readonly toolbarEnd?: ReactNode;
  readonly className?: string;
  readonly style?: CSSProperties;
  readonly ref?: Ref<FlowBuilderHandle>;
}

const clampZoom = (z: number): number => Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z)) * 100) / 100;

const isEditable = (el: EventTarget | null): boolean =>
  el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

/**
 * A visual editor for tree-shaped approval workflows.
 *
 * @example
 * <FlowBuilder defaultFlow={flow} onChange={save} currency="EUR" />
 */
export function FlowBuilder(props: FlowBuilderProps) {
  const themeContext = useThemeSettings();
  const {
    defaultFlow,
    onChange,
    stepKinds,
    labels: labelOverrides,
    currency = 'EUR',
    locale = 'en',
    dir = 'ltr',
    classNames = {},
    suggestions = {},
    renderNodeExtras,
    toolbarEnd,
    className,
    style,
    ref,
  } = props;
  const colorScheme = props.colorScheme ?? themeContext.colorScheme ?? 'light';
  const density = props.density ?? themeContext.density ?? 'comfortable';
  const inheritHostTokens = props.inheritHostTokens ?? themeContext.inheritHostTokens ?? true;
  const theme = useMemo(() => ({ ...themeContext.theme, ...props.theme }), [themeContext.theme, props.theme]);
  const scheme = useResolvedScheme(colorScheme);

  const [state, dispatch] = useReducer(editorReducer, defaultFlow, (flow) =>
    createEditorState(flow ?? createEmptyFlow()),
  );
  const flow = state.history.present;
  const [zoom, setZoom] = useState(1);
  const [portalContainer, setPortalContainer] = useState<HTMLElement | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const inspectorRef = useRef<HTMLElement>(null);

  const labels = useMemo(() => mergeLabels(labelOverrides), [labelOverrides]);
  const registry = useMemo(() => createStepKindRegistry(stepKinds), [stepKinds]);
  const format = useMemo(() => ({ currency, locale }), [currency, locale]);
  const issues = useMemo(() => validate(flow, { format, customSteps: registry.validators }), [flow, format, registry]);
  const issuesById = useMemo(() => issuesByNode(issues), [issues]);

  // Report changes after commit, never during render; the initial flow is not a change.
  const emitChange = useEffectEvent((next: Flow) => onChange?.(next));
  const [initialFlow] = useState(flow);
  useEffect(() => {
    if (flow !== initialFlow) emitChange(flow);
  }, [flow, initialFlow]);

  useImperativeHandle(
    ref,
    () => ({
      getFlow: () => flow,
      setFlow: (next) => dispatch({ type: 'replaceFlow', flow: next }),
      undo: () => dispatch({ type: 'undo' }),
      redo: () => dispatch({ type: 'redo' }),
    }),
    [flow],
  );

  const announce = useCallback((message: string) => {
    // Re-announce identical messages by toggling a zero-width suffix.
    setAnnouncement((previous) => (previous === message ? `${message}\u200b` : message));
  }, []);

  const focusInspector = useCallback(() => {
    const target = inspectorRef.current?.querySelector<HTMLElement>(
      '[data-raf-autofocus], input, select, textarea, button',
    );
    target?.focus();
  }, []);

  /** Zooms so the whole flow is visible (or, with `widthOnly`, so it fits horizontally, never above 100%). */
  const fit = useCallback(
    (widthOnly = false) => {
      const scroller = scrollRef.current;
      const tree = contentRef.current?.querySelector('[data-raf-tree]');
      if (!scroller || !tree) return;
      const rect = tree.getBoundingClientRect();
      const width = rect.width / zoom + 96;
      const height = rect.height / zoom + 80;
      if (width <= 0 || height <= 0) return;
      const byWidth = scroller.clientWidth / width;
      setZoom(clampZoom(widthOnly ? Math.min(1, byWidth) : Math.min(byWidth, scroller.clientHeight / height)));
      scroller.scrollTo({ top: 0, left: 0 });
    },
    [zoom],
  );

  // Start with the whole width of the flow in view.
  const fitOnMount = useRef(fit);
  useEffect(() => {
    fitOnMount.current(true);
  }, []);

  const config = useMemo<EditorConfig>(
    () => ({ labels, registry, format, classNames, dir, renderNodeExtras, portalContainer, suggestions }),
    [labels, registry, format, classNames, dir, renderNodeExtras, portalContainer, suggestions],
  );

  const value = useMemo(
    () => ({ state, flow, dispatch, issues, issuesById, announce, config, zoom, focusInspector }),
    [state, flow, issues, issuesById, announce, config, zoom, focusInspector],
  );

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (isEditable(event.target)) return;
    const mod = event.metaKey || event.ctrlKey;
    if (!mod) return;
    const key = event.key.toLowerCase();
    if (key === 'z' && !event.shiftKey) {
      event.preventDefault();
      if (canUndo(state.history)) {
        dispatch({ type: 'undo' });
        announce(labels.announceUndo);
      }
    } else if ((key === 'z' && event.shiftKey) || key === 'y') {
      event.preventDefault();
      if (canRedo(state.history)) {
        dispatch({ type: 'redo' });
        announce(labels.announceRedo);
      }
    }
  };

  return (
    <div
      dir={dir}
      aria-label={labels.builder}
      role="region"
      data-raf-scheme={scheme}
      data-raf-density={density}
      data-raf-host-tokens={inheritHostTokens ? undefined : 'off'}
      style={{ ...themeToStyle(theme), ...style }}
      onKeyDown={onKeyDown}
      className={cn(
        'raf-root raf:relative raf:flex raf:h-full raf:min-h-[32rem] raf:flex-col raf:overflow-hidden raf:bg-background raf:text-foreground',
        classNames.root,
        className,
      )}
    >
      <Tooltip.Provider delayDuration={350} skipDelayDuration={200}>
        <EditorProvider value={value}>
          <FlowDndProvider>
            <Toolbar onZoom={(z) => setZoom(clampZoom(z))} onFit={() => fit()} end={toolbarEnd} />
            <div className="raf:flex raf:min-h-0 raf:flex-1">
              <Palette />
              <Canvas scrollRef={scrollRef} contentRef={contentRef} />
              <Inspector panelRef={inspectorRef} />
            </div>
          </FlowDndProvider>
        </EditorProvider>
      </Tooltip.Provider>
      <div ref={setPortalContainer} data-raf-portal="" />
      <div aria-live="polite" aria-atomic="true" className="raf:sr-only" data-raf-live="">
        {announcement}
      </div>
    </div>
  );
}
