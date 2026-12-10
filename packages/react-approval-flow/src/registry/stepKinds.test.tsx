import {
  createApprovalStep,
  createCustomStep,
  createNotificationStep,
  createTaskStep,
} from '@usmansaleem10/approval-flow-core';
import { describe, expect, it } from 'vitest';

import { defaultLabels, mergeLabels } from '../i18n/labels.js';
import { THEME_TOKENS, darkTheme, lightTheme, themeToStyle } from '../theme/tokens.js';
import { builtInStepKinds, createStepKindRegistry, defineCustomStepKind, stepKey } from './stepKinds.js';

describe('step kind registry', () => {
  const quote = defineCustomStepKind<{ min: number }>({
    type: 'quote',
    label: 'Quotes',
    description: 'Collect quotes',
    defaults: { min: 3 },
    summary: (d) => `${d.min} quotes`,
    validate: (d) => (d.min < 1 ? ['Too few'] : []),
  });

  it('has the built-in kinds', () => {
    expect(builtInStepKinds.map((k) => k.key)).toEqual(['approval', 'notification', 'task']);
  });

  it('adds custom kinds and exposes their validators', () => {
    const registry = createStepKindRegistry([quote]);
    expect(registry.list.map((k) => k.key)).toEqual(['approval', 'notification', 'task', 'custom:quote']);
    const step = registry.byKey('custom:quote')?.create();
    expect(step).toMatchObject({ kind: 'custom', type: 'quote', caption: 'Quotes', data: { min: 3 } });
    expect(registry.validators.quote?.(createCustomStep('quote', { data: { min: 0 } }))).toEqual(['Too few']);
    expect(
      registry
        .get(createCustomStep('quote', { data: { min: 2 } }))
        .summary?.(createCustomStep('quote', { data: { min: 2 } }), defaultLabels),
    ).toBe('2 quotes');
  });

  it('lets hosts override built-in presentation', () => {
    const registry = createStepKindRegistry([{ ...builtInStepKinds[0]!, label: 'Sign-off' }]);
    expect(registry.get(createApprovalStep()).label).toBe('Sign-off');
    expect(registry.get(createApprovalStep()).create().kind).toBe('approval');
  });

  it('falls back for unknown custom kinds', () => {
    const registry = createStepKindRegistry();
    const unknown = createCustomStep('mystery');
    expect(registry.get(unknown)).toMatchObject({ key: 'custom:mystery', label: 'mystery' });
    expect(registry.byKey('custom:mystery')).toBeUndefined();
  });

  it('summarises built-in steps', () => {
    const registry = createStepKindRegistry();
    const approval = createApprovalStep({
      approver: { kind: 'user_list', refs: ['a', 'b'] },
      minApprovals: 2,
      slaMinutes: 2880,
    });
    expect(registry.get(approval).summary?.(approval, defaultLabels)).toBe('Specific users: a, b · 2 of 2 · 2 d');
    const fast = createApprovalStep({ slaMinutes: 90 });
    expect(registry.get(fast).summary?.(fast, defaultLabels)).toBe('Role: — · 1.5 h');
    const none = createApprovalStep({ slaMinutes: 0 });
    expect(registry.get(none).summary?.(none, defaultLabels)).toContain('no SLA');
    const note = createNotificationStep({ channel: 'sms', to: [] });
    expect(registry.get(note).summary?.(note, defaultLabels)).toBe('SMS → —');
    const task = createTaskStep({ action: '' });
    expect(registry.get(task).summary?.(task, defaultLabels)).toBe('—');
    expect(stepKey(task)).toBe('task');
    expect(stepKey(createCustomStep('x'))).toBe('custom:x');
  });
});

describe('labels', () => {
  it('merges overrides with English defaults', () => {
    expect(mergeLabels(undefined)).toBe(defaultLabels);
    const merged = mergeLabels({ undo: 'Rückgängig' });
    expect(merged.undo).toBe('Rückgängig');
    expect(merged.redo).toBe('Redo');
    expect(defaultLabels.issues(1)).toBe('1 issue');
    expect(defaultLabels.issues(3)).toBe('3 issues');
    expect(defaultLabels.stepCount(1)).toBe('1 step');
    expect(defaultLabels.bandsSkipped(1)).toMatch(/^1 notification/);
    expect(defaultLabels.bandsSkipped(2)).toMatch(/^2 notification/);
  });
});

describe('theme tokens', () => {
  it('maps tokens to prefixed CSS variables and ignores empty and unknown keys', () => {
    expect(themeToStyle({ colorPrimary: 'red', radius: '' })).toEqual({ '--raf-color-primary': 'red' });
    expect(themeToStyle({ nope: 'x' } as never)).toEqual({});
    expect(themeToStyle(undefined)).toEqual({});
    expect(Object.values(THEME_TOKENS).every((v) => v.startsWith('--raf-'))).toBe(true);
  });

  it('ships complete light and dark colour presets', () => {
    const colorKeys = Object.keys(THEME_TOKENS).filter((k) => k.startsWith('color') && k !== 'colorConnector');
    expect(Object.keys(lightTheme).sort()).toEqual(colorKeys.sort());
    expect(Object.keys(darkTheme).sort()).toEqual(colorKeys.sort());
  });
});
