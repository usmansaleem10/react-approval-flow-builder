import type { CustomStep, Flow, StageNode } from '@usmansaleem10/approval-flow-core';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { defineCustomStepKind } from '../registry/stepKinds.js';
import { testFlow } from '../test/fixtures.js';
import { ApprovalFlowThemeProvider } from '../theme/ThemeProvider.js';
import { FlowBuilder, type FlowBuilderHandle } from './FlowBuilder.js';

function setup(flow: Flow = testFlow(), props: Partial<Parameters<typeof FlowBuilder>[0]> = {}) {
  const user = userEvent.setup();
  const onChange = vi.fn<(flow: Flow) => void>();
  const ref = createRef<FlowBuilderHandle>();
  const view = render(<FlowBuilder ref={ref} defaultFlow={flow} onChange={onChange} {...props} />);
  const tree = screen.getByRole('tree', { name: 'Approval flow' });
  const inspector = screen.getByRole('complementary', { name: 'Inspector' });
  const palette = screen.getByRole('complementary', { name: 'Building blocks' });
  const item = (name: string) => within(tree).getByRole('treeitem', { name });
  const rootOrder = () =>
    Array.from(tree.querySelectorAll(':scope > [role="treeitem"]')).map((el) => el.getAttribute('aria-label'));
  const lastFlow = () => onChange.mock.lastCall?.[0];
  return { user, onChange, ref, view, tree, inspector, palette, item, rootOrder, lastFlow };
}

describe('FlowBuilder rendering', () => {
  it('exposes the flow as an ARIA tree with levels and a single tab stop', () => {
    const { tree, item } = setup();
    const items = within(tree).getAllByRole('treeitem');
    expect(items.map((el) => el.getAttribute('aria-label'))).toEqual([
      'Stage "Intake"',
      'Approval "Budget owner"',
      'Decision "Amount"',
      'branch "Small"',
      'Stage "Manager"',
      'Approval "Manager approval"',
      'branch "Large"',
      'Stage "Finance"',
      'Approval "Finance approval"',
      'Stage "Release"',
      'Notification "Notify supplier"',
    ]);
    expect(item('Stage "Manager"')).toHaveAttribute('aria-level', '3');
    expect(item('Approval "Manager approval"')).toHaveAttribute('aria-level', '4');
    expect(items.filter((el) => el.tabIndex === 0)).toHaveLength(1);
  });

  it('labels branch conditions, including what "Otherwise" covers', () => {
    const { tree } = setup();
    expect(within(tree).getByText('€0 – €5,000')).toBeInTheDocument();
    expect(within(tree).getByText('Otherwise · ≥ €5,000')).toBeInTheDocument();
  });

  it('formats amounts with the currency and locale props', () => {
    const { tree } = setup(testFlow(), { currency: 'USD', locale: 'en-US' });
    expect(within(tree).getByText('$0 – $5,000')).toBeInTheDocument();
  });

  it('gives every icon-only button an accessible name', () => {
    const { view } = setup();
    for (const button of view.container.querySelectorAll('button')) {
      const name = button.getAttribute('aria-label') ?? button.textContent.trim();
      expect(name, button.outerHTML.slice(0, 120)).toBeTruthy();
    }
  });
});

describe('palette', () => {
  it('inserts a step into the selected stage by click', async () => {
    const { user, item, palette, lastFlow } = setup();
    await user.click(within(item('Stage "Release"')).getByText('Release'));
    await user.click(within(palette).getByRole('button', { name: /^Approval/ }));
    expect(within(item('Stage "Release"')).getAllByRole('treeitem')).toHaveLength(2);
    expect(lastFlow()?.nodes[2]).toMatchObject({
      kind: 'stage',
      steps: [{ kind: 'notification' }, { kind: 'approval' }],
    });
  });

  it('inserts a node after the selection, or at the end when nothing is selected', async () => {
    const { user, item, palette, rootOrder } = setup();
    await user.click(within(palette).getByRole('button', { name: /^Stage/ }));
    expect(rootOrder()).toEqual(['Stage "Intake"', 'Decision "Amount"', 'Stage "Release"', 'Stage "New stage"']);
    await user.click(within(item('Stage "Intake"')).getByText('Intake'));
    await user.click(within(palette).getByRole('button', { name: /^Decision/ }));
    expect(rootOrder()[1]).toBe('Decision "Decision"');
  });

  it('creates a stage around a step when no stage is selected', async () => {
    const { user, palette, rootOrder } = setup();
    await user.click(within(palette).getByRole('button', { name: /^Notification/ }));
    expect(rootOrder().at(-1)).toBe('Stage "Stage"');
  });
});

describe('inspector', () => {
  it('edits the selected step and reflects it on the canvas', async () => {
    const { user, item, inspector, lastFlow } = setup();
    await user.click(item('Approval "Manager approval"'));
    const caption = within(inspector).getByLabelText('Caption');
    await user.clear(caption);
    await user.type(caption, 'Line manager');
    expect(item('Approval "Line manager"')).toBeInTheDocument();

    const refs = within(inspector).getByLabelText('Approvers');
    await user.type(refs, 'cfo{Enter}');
    expect(within(inspector).getByRole('button', { name: 'Remove cfo' })).toBeInTheDocument();
    expect(lastFlow()?.nodes[1]).toMatchObject({
      branches: [{ sequence: [{ steps: [{ caption: 'Line manager', approver: { refs: ['manager', 'cfo'] } }] }] }, {}],
    });
  });

  it('shows field-level validation messages', async () => {
    const { user, item, inspector } = setup();
    await user.click(item('Approval "Budget owner"'));
    await user.clear(within(inspector).getByLabelText('Response time (hours)'));
    expect(
      within(inspector).getByText('"Budget owner" needs a response time (SLA) greater than zero.'),
    ).toBeInTheDocument();
    expect(within(inspector).getByLabelText('Response time (hours)')).toHaveAttribute('aria-invalid', 'true');
  });

  it('stores the SLA in minutes', async () => {
    const { user, item, inspector, lastFlow } = setup();
    await user.click(item('Approval "Budget owner"'));
    const sla = within(inspector).getByLabelText('Response time (hours)');
    await user.clear(sla);
    await user.type(sla, '1.5');
    expect(lastFlow()?.nodes[0]).toMatchObject({ steps: [{ slaMinutes: 90 }] });
  });

  it('edits a branch condition and toggles the default branch', async () => {
    const { user, item, inspector, tree } = setup();
    await user.click(within(item('branch "Small"')).getByText('Small'));
    const to = within(inspector).getByLabelText('To (exclusive)');
    await user.clear(to);
    await user.type(to, '7500');
    expect(within(tree).getByText('€0 – €7,500')).toBeInTheDocument();

    await user.click(within(inspector).getByRole('switch', { name: '"Otherwise" branch' }));
    expect(within(tree).queryByText('€0 – €7,500')).not.toBeInTheDocument();
  });

  it('opens on Enter from the canvas', async () => {
    const { user, item, inspector } = setup();
    await user.click(within(item('Stage "Intake"')).getByText('Intake'));
    await user.keyboard('{Enter}');
    expect(within(inspector).getByLabelText('Title')).toHaveFocus();
  });
});

describe('keyboard', () => {
  it('moves the selection with arrow keys', async () => {
    const { user, item } = setup();
    await user.click(within(item('Stage "Intake"')).getByText('Intake'));
    await user.keyboard('{ArrowDown}');
    expect(item('Approval "Budget owner"')).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(item('Decision "Amount"')).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(item('branch "Small"')).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(item('Decision "Amount"')).toHaveFocus();
    await user.keyboard('{End}');
    expect(item('Notification "Notify supplier"')).toHaveFocus();
    await user.keyboard('{Home}');
    expect(item('Stage "Intake"')).toHaveFocus();
  });

  it('moves nodes, steps and branches with Alt+Arrow', async () => {
    const { user, item, rootOrder, tree } = setup();
    await user.click(within(item('Stage "Intake"')).getByText('Intake'));
    await user.keyboard('{Alt>}{ArrowDown}{/Alt}');
    expect(rootOrder()).toEqual(['Decision "Amount"', 'Stage "Intake"', 'Stage "Release"']);
    expect(item('Stage "Intake"')).toHaveFocus();

    // A step at the bottom of its stage hops into the next stage.
    await user.click(item('Approval "Budget owner"'));
    await user.keyboard('{Alt>}{ArrowDown}{/Alt}');
    expect(
      within(item('Stage "Release"'))
        .getAllByRole('treeitem')
        .map((el) => el.getAttribute('aria-label')),
    ).toEqual(['Approval "Budget owner"', 'Notification "Notify supplier"']);

    await user.click(within(item('branch "Small"')).getByText('Small'));
    await user.keyboard('{Alt>}{ArrowRight}{/Alt}');
    expect(Array.from(tree.querySelectorAll('[data-raf-branch]')).map((el) => el.getAttribute('aria-label'))).toEqual([
      'branch "Large"',
      'branch "Small"',
    ]);
  });

  it('deletes with Delete and restores with undo and redo', async () => {
    const { user, item, rootOrder, view } = setup();
    await user.click(within(item('Stage "Release"')).getByText('Release'));
    await user.keyboard('{Delete}');
    expect(rootOrder()).toEqual(['Stage "Intake"', 'Decision "Amount"']);
    expect(view.container.querySelector('[data-raf-live]')).toHaveTextContent('Stage "Release" deleted.');

    await user.keyboard('{Control>}z{/Control}');
    expect(rootOrder()).toEqual(['Stage "Intake"', 'Decision "Amount"', 'Stage "Release"']);
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}');
    expect(rootOrder()).toEqual(['Stage "Intake"', 'Decision "Amount"']);
  });

  it('undoes and redoes from the toolbar, merging typing into one step', async () => {
    const { user, item, inspector } = setup();
    const undo = screen.getByRole('button', { name: /^Undo/ });
    const redo = screen.getByRole('button', { name: /^Redo/ });
    expect(undo).toBeDisabled();
    await user.click(within(item('Stage "Intake"')).getByText('Intake'));
    await user.type(within(inspector).getByLabelText('Title'), ' desk');
    expect(item('Stage "Intake desk"')).toBeInTheDocument();
    await user.click(undo);
    expect(item('Stage "Intake"')).toBeInTheDocument();
    await user.click(redo);
    expect(item('Stage "Intake desk"')).toBeInTheDocument();
  });
});

describe('validation', () => {
  const invalidFlow = (): Flow => {
    const flow = testFlow();
    return { ...flow, nodes: [...flow.nodes, { kind: 'stage', id: 'empty', title: 'Empty', steps: [] }] };
  };

  it('badges invalid nodes and counts issues in the toolbar', () => {
    const { item } = setup(invalidFlow());
    const badge = within(item('Stage "Empty"')).getByRole('img', { name: '1 issue' });
    expect(badge).toHaveAttribute('data-raf-issue-badge', 'error');
    expect(screen.getByRole('button', { name: /Validate/ })).toHaveTextContent('1 issue');
  });

  it('lists issues and selects the node when an issue is clicked', async () => {
    const { user, item } = setup(invalidFlow());
    await user.click(screen.getByRole('button', { name: /Validate/ }));
    await user.click(await screen.findByRole('button', { name: /has no steps/ }));
    expect(item('Stage "Empty"')).toHaveAttribute('aria-selected', 'true');
  });

  it('reports a clean flow', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: /Validate/ }));
    expect(await screen.findByText('No issues. This flow is ready to use.')).toBeInTheDocument();
  });
});

describe('extensibility and theming', () => {
  const signKind = defineCustomStepKind<{ signer: string }>({
    type: 'sign',
    label: 'Sign contract',
    description: 'E-signature',
    defaults: { signer: '' },
    summary: (data) => `Signer: ${data.signer || 'none'}`,
    validate: (data) => (data.signer ? [] : ['Choose a signer.']),
    Inspector: ({ step, onChange }) => (
      <label>
        Signer
        <input
          value={step.data.signer}
          onChange={(e) => onChange((s) => ({ ...s, data: { signer: e.target.value } }))}
        />
      </label>
    ),
  });

  it('adds custom step kinds to the palette, canvas, inspector and validation', async () => {
    const { user, item, palette, inspector, lastFlow } = setup(testFlow(), { stepKinds: [signKind] });
    await user.click(within(item('Stage "Release"')).getByText('Release'));
    await user.click(within(palette).getByRole('button', { name: /Sign contract/ }));
    expect(item('Sign contract "Sign contract"')).toHaveTextContent('Signer: none');
    expect(within(inspector).getAllByText('Choose a signer.').length).toBeGreaterThan(0);
    await user.type(within(inspector).getByLabelText('Signer'), 'cfo');
    expect(item('Sign contract "Sign contract"')).toHaveTextContent('Signer: cfo');
    const step = (lastFlow()?.nodes[2] as StageNode).steps[1] as CustomStep;
    expect(step).toMatchObject({ kind: 'custom', type: 'sign', data: { signer: 'cfo' } });
  });

  it('writes theme tokens as CSS variables and sets scheme, density and direction', () => {
    const { view } = setup(testFlow(), {
      theme: { colorPrimary: 'red', radius: '4px' },
      colorScheme: 'dark',
      density: 'compact',
      dir: 'rtl',
      inheritHostTokens: false,
    });
    const root = view.container.querySelector<HTMLElement>('.raf-root')!;
    expect(root.style.getPropertyValue('--raf-color-primary')).toBe('red');
    expect(root.style.getPropertyValue('--raf-radius')).toBe('4px');
    expect(root).toHaveAttribute('data-raf-scheme', 'dark');
    expect(root).toHaveAttribute('data-raf-density', 'compact');
    expect(root).toHaveAttribute('data-raf-host-tokens', 'off');
    expect(root).toHaveAttribute('dir', 'rtl');
  });

  it('reads theme settings from the provider, with props taking precedence', () => {
    const view = render(
      <ApprovalFlowThemeProvider theme={{ colorPrimary: 'blue', colorBorder: 'gray' }} density="compact">
        <FlowBuilder defaultFlow={testFlow()} theme={{ colorPrimary: 'green' }} />
      </ApprovalFlowThemeProvider>,
    );
    const root = view.container.querySelector<HTMLElement>('.raf-root')!;
    expect(root.style.getPropertyValue('--raf-color-primary')).toBe('green');
    expect(root.style.getPropertyValue('--raf-color-border')).toBe('gray');
    expect(root).toHaveAttribute('data-raf-density', 'compact');
  });

  it('translates strings through the labels prop', () => {
    setup(testFlow(), { labels: { validate: 'Prüfen', start: 'Beginn' } });
    expect(screen.getByRole('button', { name: /Prüfen/ })).toBeInTheDocument();
  });

  it('exposes an imperative handle', () => {
    const { ref, rootOrder } = setup();
    expect(ref.current?.getFlow().id).toBe('flow');
    act(() => ref.current?.setFlow({ ...testFlow(), nodes: [] }));
    expect(rootOrder()).toEqual([]);
    act(() => ref.current?.undo());
    expect(rootOrder()).toHaveLength(3);
    act(() => ref.current?.redo());
    expect(rootOrder()).toEqual([]);
  });
});
