import { type ReactNode, createContext, useContext, useMemo, useSyncExternalStore } from 'react';

import type { ApprovalFlowTheme, ColorScheme, Density } from './tokens.js';

export interface ThemeSettings {
  /** Token overrides written as CSS variables on the builder root. */
  readonly theme?: ApprovalFlowTheme;
  /** Picks the built-in palette used for tokens neither you nor the host app define. */
  readonly colorScheme?: ColorScheme;
  readonly density?: Density;
  /** Follow the host's shadcn/ui tokens (`--primary`, `--border`, ...) when defined. Default `true`. */
  readonly inheritHostTokens?: boolean;
}

const ThemeContext = createContext<ThemeSettings>({});

/**
 * Provides theme settings to every builder below it. Props given directly to
 * `<FlowBuilder>` take precedence over the provider.
 */
export function ApprovalFlowThemeProvider({
  children,
  ...settings
}: ThemeSettings & { readonly children: ReactNode }) {
  const parent = useContext(ThemeContext);
  const { theme, colorScheme, density, inheritHostTokens } = settings;
  const value = useMemo<ThemeSettings>(
    () => ({
      ...parent,
      ...(colorScheme ? { colorScheme } : {}),
      ...(density ? { density } : {}),
      ...(inheritHostTokens === undefined ? {} : { inheritHostTokens }),
      theme: { ...parent.theme, ...theme },
    }),
    [parent, theme, colorScheme, density, inheritHostTokens],
  );
  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export function useThemeSettings(): ThemeSettings {
  return useContext(ThemeContext);
}

const darkQuery = '(prefers-color-scheme: dark)';

function subscribe(onChange: () => void): () => void {
  if (typeof window === 'undefined' || !('matchMedia' in window)) return () => undefined;
  const media = window.matchMedia(darkQuery);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

/** Resolves `system` to the user's current OS preference. */
export function useResolvedScheme(scheme: ColorScheme): 'light' | 'dark' {
  const prefersDark = useSyncExternalStore(
    subscribe,
    () => typeof window !== 'undefined' && 'matchMedia' in window && window.matchMedia(darkQuery).matches,
    () => false,
  );
  if (scheme === 'system') return prefersDark ? 'dark' : 'light';
  return scheme;
}
