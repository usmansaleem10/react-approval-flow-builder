import type { CSSProperties } from 'react';

/**
 * Public design tokens. Each maps to a `--raf-*` CSS custom property.
 * Unset tokens fall back to the host's shadcn/ui tokens (`--primary`, `--border`, ...)
 * when present, then to the built-in palette for the active color scheme.
 */
export const THEME_TOKENS = {
  colorBackground: '--raf-color-background',
  colorForeground: '--raf-color-foreground',
  colorCard: '--raf-color-card',
  colorCardForeground: '--raf-color-card-foreground',
  colorPopover: '--raf-color-popover',
  colorPopoverForeground: '--raf-color-popover-foreground',
  colorMuted: '--raf-color-muted',
  colorMutedForeground: '--raf-color-muted-foreground',
  colorAccent: '--raf-color-accent',
  colorAccentForeground: '--raf-color-accent-foreground',
  colorBorder: '--raf-color-border',
  colorInput: '--raf-color-input',
  colorPrimary: '--raf-color-primary',
  colorPrimaryForeground: '--raf-color-primary-foreground',
  colorRing: '--raf-color-ring',
  colorSuccess: '--raf-color-success',
  colorWarning: '--raf-color-warning',
  colorDanger: '--raf-color-danger',
  colorCanvas: '--raf-color-canvas',
  colorConnector: '--raf-color-connector',
  radius: '--raf-radius',
  fontSans: '--raf-font-sans',
  fontMono: '--raf-font-mono',
  fontSize: '--raf-font-size',
  shadowCard: '--raf-shadow-card',
  shadowPop: '--raf-shadow-pop',
  connectorWidth: '--raf-connector-width',
  connectorLength: '--raf-connector-length',
  stageWidth: '--raf-stage-width',
  stepMinHeight: '--raf-step-min-height',
  density: '--raf-density',
} as const;

export type ThemeToken = keyof typeof THEME_TOKENS;

/** A partial set of token values, e.g. `{ colorPrimary: 'oklch(0.6 0.2 150)', radius: '6px' }`. */
export type ApprovalFlowTheme = Partial<Record<ThemeToken, string>>;

export type ColorScheme = 'light' | 'dark' | 'system';
export type Density = 'comfortable' | 'compact';

/** Writes a theme as inline CSS variables. Unknown keys are ignored. */
export function themeToStyle(theme: ApprovalFlowTheme | undefined): CSSProperties {
  const style: Record<string, string> = {};
  if (!theme) return style;
  for (const [key, value] of Object.entries(theme)) {
    const cssVar = (THEME_TOKENS as Record<string, string | undefined>)[key];
    if (cssVar && value !== undefined && value !== '') style[cssVar] = value;
  }
  return style as CSSProperties;
}

/** Explicit light palette (identical to the built-in fallback, but overrides host tokens). */
export const lightTheme: ApprovalFlowTheme = {
  colorBackground: 'oklch(0.985 0.002 250)',
  colorForeground: 'oklch(0.21 0.02 260)',
  colorCard: 'oklch(1 0 0)',
  colorCardForeground: 'oklch(0.21 0.02 260)',
  colorPopover: 'oklch(1 0 0)',
  colorPopoverForeground: 'oklch(0.21 0.02 260)',
  colorMuted: 'oklch(0.965 0.004 250)',
  colorMutedForeground: 'oklch(0.5 0.02 260)',
  colorAccent: 'oklch(0.955 0.01 250)',
  colorAccentForeground: 'oklch(0.25 0.03 260)',
  colorBorder: 'oklch(0.91 0.006 250)',
  colorInput: 'oklch(0.88 0.008 250)',
  colorPrimary: 'oklch(0.52 0.16 262)',
  colorPrimaryForeground: 'oklch(0.985 0.005 260)',
  colorRing: 'oklch(0.62 0.15 262)',
  colorSuccess: 'oklch(0.58 0.13 155)',
  colorWarning: 'oklch(0.7 0.15 70)',
  colorDanger: 'oklch(0.58 0.2 27)',
  colorCanvas: 'oklch(0.975 0.003 250)',
};

/** Explicit dark palette. */
export const darkTheme: ApprovalFlowTheme = {
  colorBackground: 'oklch(0.17 0.01 260)',
  colorForeground: 'oklch(0.95 0.005 260)',
  colorCard: 'oklch(0.21 0.012 260)',
  colorCardForeground: 'oklch(0.95 0.005 260)',
  colorPopover: 'oklch(0.23 0.012 260)',
  colorPopoverForeground: 'oklch(0.95 0.005 260)',
  colorMuted: 'oklch(0.25 0.012 260)',
  colorMutedForeground: 'oklch(0.7 0.015 260)',
  colorAccent: 'oklch(0.27 0.015 260)',
  colorAccentForeground: 'oklch(0.95 0.005 260)',
  colorBorder: 'oklch(0.3 0.012 260)',
  colorInput: 'oklch(0.34 0.012 260)',
  colorPrimary: 'oklch(0.68 0.15 262)',
  colorPrimaryForeground: 'oklch(0.17 0.02 262)',
  colorRing: 'oklch(0.68 0.15 262)',
  colorSuccess: 'oklch(0.7 0.14 155)',
  colorWarning: 'oklch(0.78 0.14 75)',
  colorDanger: 'oklch(0.68 0.19 25)',
  colorCanvas: 'oklch(0.15 0.008 260)',
};
