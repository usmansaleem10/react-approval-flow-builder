import {
  type Flow,
  createEmptyFlow,
  createLeaveRequestFlow,
  createPurchaseOrderFlow,
  parseFlowJson,
  serializeFlow,
} from '@usmansaleem10/approval-flow-core';
import {
  type ApprovalFlowTheme,
  type Density,
  FlowBuilder,
  type FlowBuilderHandle,
} from '@usmansaleem10/react-approval-flow';
import { useEffect, useMemo, useRef, useState } from 'react';

import { quoteStepKind } from './customSteps';

const STORAGE_KEY = 'approval-flow-demo:flow';
const PREFS_KEY = 'approval-flow-demo:prefs';

const PRESETS = {
  purchase: { label: 'Purchase order by amount', create: createPurchaseOrderFlow },
  leave: { label: 'Leave request', create: createLeaveRequestFlow },
  empty: { label: 'Empty', create: createEmptyFlow },
} as const;
type PresetKey = keyof typeof PRESETS;

/** Three white-label brands, to show the builder re-themes through tokens alone. */
const BRANDS: Record<string, { label: string; light: ApprovalFlowTheme; dark: ApprovalFlowTheme }> = {
  indigo: { label: 'Indigo', light: {}, dark: {} },
  teal: {
    label: 'Clinic',
    light: {
      colorPrimary: 'oklch(0.55 0.11 185)',
      colorRing: 'oklch(0.62 0.11 185)',
      radius: '0.875rem',
      colorCanvas: 'oklch(0.975 0.006 185)',
    },
    dark: {
      colorPrimary: 'oklch(0.72 0.12 185)',
      colorPrimaryForeground: 'oklch(0.18 0.03 185)',
      colorRing: 'oklch(0.72 0.12 185)',
      radius: '0.875rem',
    },
  },
  ledger: {
    label: 'Ledger',
    light: {
      colorPrimary: 'oklch(0.32 0.06 255)',
      colorRing: 'oklch(0.55 0.1 255)',
      colorAccent: 'oklch(0.95 0.03 85)',
      colorAccentForeground: 'oklch(0.35 0.06 70)',
      radius: '0.375rem',
      fontSans: "'Georgia', ui-serif, serif",
    },
    dark: {
      colorPrimary: 'oklch(0.8 0.12 85)',
      colorPrimaryForeground: 'oklch(0.2 0.03 85)',
      colorRing: 'oklch(0.8 0.12 85)',
      radius: '0.375rem',
      fontSans: "'Georgia', ui-serif, serif",
    },
  },
};

interface Prefs {
  brand: string;
  dark: boolean;
  density: Density;
  rtl: boolean;
}

function readPrefs(): Partial<Prefs> | null {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    return raw ? (JSON.parse(raw) as Partial<Prefs>) : null;
  } catch {
    return null;
  }
}

function loadFlow(): Flow {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = parseFlowJson(raw);
      if (parsed.ok) return parsed.flow;
    }
  } catch {
    // Storage can be unavailable (private mode, quota); fall back to the preset.
  }
  return createPurchaseOrderFlow();
}

function saveFlow(flow: Flow): void {
  try {
    localStorage.setItem(STORAGE_KEY, serializeFlow(flow));
  } catch {
    // Ignore: persistence is a convenience in the demo.
  }
}

const params = new URLSearchParams(window.location.search);

export function App() {
  const builder = useRef<FlowBuilderHandle>(null);
  const [initialFlow] = useState(() => (params.has('fresh') ? createPurchaseOrderFlow() : loadFlow()));
  const [prefs, setPrefs] = useState<Prefs>(() => ({
    brand: 'indigo',
    dark:
      params.get('theme') === 'dark' ||
      (!params.has('theme') && window.matchMedia('(prefers-color-scheme: dark)').matches),
    density: 'comfortable',
    rtl: false,
    ...(params.has('fresh') ? {} : readPrefs()),
    ...(params.get('theme') ? { dark: params.get('theme') === 'dark' } : {}),
  }));

  useEffect(() => {
    document.documentElement.classList.toggle('dark', prefs.dark);
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }, [prefs]);

  const brand = BRANDS[prefs.brand] ?? BRANDS.indigo;
  const theme = useMemo(() => (prefs.dark ? brand?.dark : brand?.light) ?? {}, [brand, prefs.dark]);
  const stepKinds = useMemo(() => [quoteStepKind], []);
  const suggestions = useMemo(
    () => ({
      approverRefs: {
        role: ['cfo', 'ceo', 'procurement_lead', 'medical_director'],
        department_role: ['finance:controller', 'hr:officer', 'it:manager'],
        reporting_line: ['direct_manager', 'skip_level_manager'],
        authority_band: ['B1', 'B2', 'B3'],
        user_list: ['amira@example.com', 'jonas@example.com', 'li@example.com'],
      },
      editableFields: ['quantity', 'unit_price', 'cost_center', 'gl_account', 'delivery_date'],
    }),
    [],
  );

  const loadPreset = (key: PresetKey) => builder.current?.setFlow(PRESETS[key].create());

  return (
    <div className="flex h-dvh flex-col bg-shell text-shell-foreground">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-shell-border px-4 py-2.5">
        <div className="flex items-center gap-2.5">
          <span aria-hidden="true" className="grid size-7 place-items-center rounded-lg bg-shell-primary text-white">
            <svg
              width="16"
              height="16"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            >
              <path d="M8 2.5v3.5M8 6 4.5 9.5v4M8 6l3.5 3.5v4" />
            </svg>
          </span>
          <div className="leading-tight">
            <h1 className="text-sm font-semibold">Approval Flow Builder</h1>
            <p className="text-xs text-shell-muted">
              Drag, drop and validate approval policies. Everything here is open source.
            </p>
          </div>
        </div>
        <div className="ms-auto flex flex-wrap items-center gap-3 text-xs">
          <label className="flex items-center gap-1.5">
            <span className="text-shell-muted">Preset</span>
            <select
              data-testid="preset"
              defaultValue=""
              onChange={(e) => {
                if (e.target.value) loadPreset(e.target.value as PresetKey);
                e.target.value = '';
              }}
              className="h-8 rounded-md border border-shell-border bg-shell-card px-2"
            >
              <option value="" disabled>
                Load…
              </option>
              {Object.entries(PRESETS).map(([key, preset]) => (
                <option key={key} value={key}>
                  {preset.label}
                </option>
              ))}
            </select>
          </label>
          <fieldset className="flex items-center gap-1.5">
            <legend className="sr-only">Brand theme</legend>
            <span className="text-shell-muted" aria-hidden="true">
              Theme
            </span>
            <div className="flex rounded-md border border-shell-border bg-shell-card p-0.5">
              {Object.entries(BRANDS).map(([key, b]) => (
                <label
                  key={key}
                  className="cursor-pointer rounded px-2 py-1 has-checked:bg-shell-primary has-checked:text-white"
                >
                  <input
                    type="radio"
                    name="brand"
                    value={key}
                    checked={prefs.brand === key}
                    onChange={() => setPrefs((p) => ({ ...p, brand: key }))}
                    className="sr-only"
                  />
                  {b.label}
                </label>
              ))}
            </div>
          </fieldset>
          <Toggle
            label="Dark"
            checked={prefs.dark}
            onChange={(dark) => setPrefs((p) => ({ ...p, dark }))}
            testId="dark-toggle"
          />
          <Toggle
            label="Compact"
            checked={prefs.density === 'compact'}
            onChange={(c) => setPrefs((p) => ({ ...p, density: c ? 'compact' : 'comfortable' }))}
          />
          <Toggle label="RTL" checked={prefs.rtl} onChange={(rtl) => setPrefs((p) => ({ ...p, rtl }))} />
          <a
            className="font-medium text-shell-primary hover:underline"
            href="https://github.com/usmansaleem10/react-approval-flow-builder"
          >
            GitHub
          </a>
        </div>
      </header>
      <main className="min-h-0 flex-1">
        <FlowBuilder
          ref={builder}
          defaultFlow={initialFlow}
          onChange={saveFlow}
          theme={theme}
          colorScheme={prefs.dark ? 'dark' : 'light'}
          density={prefs.density}
          dir={prefs.rtl ? 'rtl' : 'ltr'}
          stepKinds={stepKinds}
          suggestions={suggestions}
          currency="EUR"
          locale="en"
        />
      </main>
    </div>
  );
}

function Toggle({
  label,
  checked,
  onChange,
  testId,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  testId?: string;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-1.5">
      <input
        type="checkbox"
        data-testid={testId}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span className="relative h-4 w-7 rounded-full bg-shell-border transition-colors peer-checked:bg-shell-primary peer-focus-visible:ring-2 peer-focus-visible:ring-shell-primary/40 after:absolute after:start-0.5 after:top-0.5 after:size-3 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-3 rtl:peer-checked:after:-translate-x-3" />
      {label}
    </label>
  );
}
