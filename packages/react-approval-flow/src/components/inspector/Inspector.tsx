import {
  type ApprovalStep,
  type Branch,
  type DecisionNode,
  type FlowNode,
  type NotificationStep,
  type StageNode,
  type Step,
  type TaskStep,
  type ValidationIssue,
  describeBranch,
  locate,
} from '@usmansaleem10/approval-flow-core';
import { type ReactNode, type RefObject, useId } from 'react';

import { useEditor } from '../../state/context.js';
import { IssueBadge } from '../canvas/IssueBadge.js';
import { STEP_TONES } from '../canvas/StepRow.js';
import { cn } from '../ui/cn.js';
import { AlertIcon, DecisionIcon, EndIcon, LayersIcon, PlusIcon, StageIcon, TrashIcon } from '../ui/icons.js';
import { Button, Switch } from '../ui/primitives.js';
import { ConditionEditor } from './ConditionEditor.js';
import { TextField, fieldOf, fieldError } from './fields.js';
import { ApprovalForm, NotificationForm, TaskForm } from './StepForms.js';

/** The right-hand panel: edits whatever is selected, or the flow itself when nothing is. */
export function Inspector({ panelRef }: { readonly panelRef: RefObject<HTMLElement | null> }) {
  const { flow, state, issuesById, config } = useEditor();
  const { labels, classNames } = config;
  const loc = state.selectedId ? locate(flow, state.selectedId) : null;
  const ownIssues = loc
    ? (issuesById.get(state.selectedId ?? '') ?? []).filter((i) => i.targetId === state.selectedId)
    : [];
  const headingId = useId();

  return (
    <aside
      ref={panelRef}
      aria-labelledby={headingId}
      data-raf-inspector=""
      className={cn(
        'raf:flex raf:w-80 raf:shrink-0 raf:flex-col raf:overflow-y-auto raf:border-s raf:border-border raf:bg-background',
        classNames.inspector,
      )}
    >
      <h2 id={headingId} className="raf:sr-only">
        {labels.inspector}
      </h2>
      {!loc ? (
        <FlowPanel />
      ) : loc.kind === 'node' ? (
        <NodePanel node={loc.node} issues={ownIssues} />
      ) : loc.kind === 'step' ? (
        <StepPanel step={loc.step} issues={ownIssues} />
      ) : (
        <BranchPanel branch={loc.branch} decision={loc.decision} issues={ownIssues} />
      )}
    </aside>
  );
}

function PanelHeader({
  icon,
  tone,
  kind,
  title,
  issues,
  actions,
}: {
  icon: ReactNode;
  tone: string;
  kind: string;
  title: string;
  issues: readonly ValidationIssue[];
  actions?: ReactNode;
}) {
  return (
    <div className="raf:flex raf:items-center raf:gap-2.5 raf:border-b raf:border-border raf:px-4 raf:py-3">
      <span
        aria-hidden="true"
        className={cn('raf:grid raf:size-8 raf:shrink-0 raf:place-items-center raf:rounded-lg', tone)}
      >
        {icon}
      </span>
      <div className="raf:flex raf:min-w-0 raf:flex-1 raf:flex-col">
        <span className="raf:text-[11px] raf:font-semibold raf:tracking-wide raf:text-muted-foreground raf:uppercase">
          {kind}
        </span>
        <span dir="auto" className="raf:truncate raf:text-sm raf:font-semibold">
          {title}
        </span>
      </div>
      <IssueBadge issues={issues} />
      {actions}
    </div>
  );
}

/** Issues that do not belong to a specific field. */
function GeneralIssues({ issues }: { issues: readonly ValidationIssue[] }) {
  const { config } = useEditor();
  const general = issues.filter((i) => fieldOf(i) === null);
  if (general.length === 0) return null;
  return (
    <ul className="raf:flex raf:flex-col raf:gap-1.5">
      {general.map((issue) => (
        <li
          key={issue.key}
          className={cn(
            'raf:flex raf:gap-2 raf:rounded-md raf:px-2.5 raf:py-2 raf:text-xs',
            issue.severity === 'error' ? 'raf:bg-danger/10 raf:text-danger' : 'raf:bg-warning/12 raf:text-warning',
          )}
        >
          <AlertIcon size={14} className="raf:mt-px" />
          <span>{config.labels.issueMessage(issue)}</span>
        </li>
      ))}
    </ul>
  );
}

function Body({ children }: { children: ReactNode }) {
  return <div className="raf:flex raf:flex-col raf:gap-4 raf:p-4">{children}</div>;
}

function DeleteButton({ id }: { id: string }) {
  const { dispatch, config } = useEditor();
  return (
    <Button
      variant="ghost"
      size="sm"
      className="raf:self-start raf:text-danger raf:hover:bg-danger/10 raf:hover:text-danger"
      onClick={() => dispatch({ type: 'remove', id })}
    >
      <TrashIcon size={14} />
      {config.labels.remove}
    </Button>
  );
}

function FlowPanel() {
  const { flow, dispatch, config, issues } = useEditor();
  const { labels } = config;
  const flowIssues = issues.filter((i) => i.targetKind === 'flow');
  return (
    <>
      <PanelHeader
        icon={<LayersIcon />}
        tone="raf:bg-muted raf:text-muted-foreground"
        kind={labels.canvas}
        title={flow.name || labels.untitled}
        issues={flowIssues}
      />
      <Body>
        <TextField
          label={labels.flowName}
          value={flow.name}
          autoFocusKey="flow"
          error={fieldError(flowIssues, 'name', labels)}
          onChange={(name) => dispatch({ type: 'updateMeta', patch: { name }, field: 'name' })}
        />
        <TextField
          label={labels.documentType}
          value={flow.documentType}
          onChange={(documentType) => dispatch({ type: 'updateMeta', patch: { documentType }, field: 'documentType' })}
        />
        <GeneralIssues issues={flowIssues} />
        <div className="raf:rounded-lg raf:border raf:border-dashed raf:border-border raf:p-4 raf:text-center">
          <p className="raf:text-sm raf:font-medium">{labels.inspectorEmpty}</p>
          <p className="raf:mt-1 raf:text-xs raf:text-muted-foreground">{labels.inspectorEmptyHint}</p>
        </div>
      </Body>
    </>
  );
}

function NodePanel({ node, issues }: { node: FlowNode; issues: readonly ValidationIssue[] }) {
  const { dispatch, config } = useEditor();
  const { labels } = config;
  const update = <N extends FlowNode>(updater: (n: N) => N, field?: string) =>
    dispatch({
      type: 'updateNode',
      id: node.id,
      updater: updater as unknown as (n: FlowNode) => FlowNode,
      ...(field ? { field } : {}),
    });
  const titleError = fieldError(issues, 'title', labels);

  if (node.kind === 'end') {
    return (
      <>
        <PanelHeader
          icon={<EndIcon />}
          tone="raf:bg-danger/10 raf:text-danger"
          kind={labels.nodeKind.end}
          title={labels.end}
          issues={issues}
        />
        <Body>
          <p className="raf:text-sm raf:text-muted-foreground">{labels.endDescription}</p>
          <GeneralIssues issues={issues} />
          <DeleteButton id={node.id} />
        </Body>
      </>
    );
  }
  const isStage = node.kind === 'stage';
  return (
    <>
      <PanelHeader
        icon={isStage ? <StageIcon /> : <DecisionIcon />}
        tone={isStage ? 'raf:bg-primary/10 raf:text-primary' : 'raf:bg-accent raf:text-accent-foreground'}
        kind={labels.nodeKind[node.kind]}
        title={node.title || labels.untitled}
        issues={issues}
      />
      <Body>
        <GeneralIssues issues={issues} />
        <TextField
          label={labels.title}
          value={node.title}
          error={titleError}
          autoFocusKey="node"
          onChange={(title) => update<StageNode | DecisionNode>((n) => ({ ...n, title }), 'title')}
        />
        {node.kind === 'decision' ? <BranchList decision={node} /> : null}
        <DeleteButton id={node.id} />
      </Body>
    </>
  );
}

function BranchList({ decision }: { decision: DecisionNode }) {
  const { dispatch, config, issuesById } = useEditor();
  const { labels, format } = config;
  return (
    <div className="raf:flex raf:flex-col raf:gap-1.5">
      <span className="raf:text-xs raf:font-medium raf:text-muted-foreground">{labels.branches}</span>
      <ul className="raf:flex raf:flex-col raf:gap-1">
        {decision.branches.map((branch) => (
          <li key={branch.id}>
            <button
              type="button"
              onClick={() => dispatch({ type: 'select', id: branch.id })}
              className="raf:flex raf:w-full raf:items-center raf:gap-2 raf:rounded-md raf:border raf:border-border raf:bg-card raf:px-2.5 raf:py-1.5 raf:text-start raf:text-sm raf:hover:bg-accent raf:coarse:min-h-11"
            >
              <span className="raf:min-w-0 raf:flex-1 raf:truncate raf:font-medium">
                {branch.label || labels.untitled}
              </span>
              <span dir="auto" className="raf:truncate raf:text-xs raf:text-muted-foreground">
                {describeBranch(branch, decision, format)}
              </span>
              <IssueBadge issues={(issuesById.get(branch.id) ?? []).filter((i) => i.targetId === branch.id)} />
            </button>
          </li>
        ))}
      </ul>
      <Button
        size="sm"
        variant="secondary"
        className="raf:self-start"
        onClick={() => dispatch({ type: 'addBranch', decisionId: decision.id })}
      >
        <PlusIcon size={12} />
        {labels.addBranch}
      </Button>
    </div>
  );
}

function BranchPanel({
  branch,
  decision,
  issues,
}: {
  branch: Branch;
  decision: DecisionNode;
  issues: readonly ValidationIssue[];
}) {
  const { dispatch, config } = useEditor();
  const { labels, format } = config;
  const update = (updater: (b: Branch) => Branch, field?: string) =>
    dispatch({ type: 'updateBranch', id: branch.id, updater, ...(field ? { field } : {}) });
  const isDefault = branch.condition === null;
  return (
    <>
      <PanelHeader
        icon={<DecisionIcon />}
        tone="raf:bg-accent raf:text-accent-foreground"
        kind={`${labels.nodeKind.decision}: ${decision.title}`}
        title={branch.label || labels.untitled}
        issues={issues}
      />
      <Body>
        <GeneralIssues issues={issues} />
        <TextField
          label={labels.label}
          value={branch.label}
          autoFocusKey="branch"
          error={fieldError(issues, 'label', labels)}
          onChange={(label) => update((b) => ({ ...b, label }), 'label')}
        />
        <Switch
          label={labels.defaultBranch}
          hint={isDefault ? describeBranch(branch, decision, format) : labels.defaultBranchHint}
          checked={isDefault}
          onCheckedChange={(checked) => {
            if (checked) dispatch({ type: 'setDefaultBranch', id: branch.id });
            else update((b) => ({ ...b, condition: { field: 'amount', op: 'gte', value: 0 } }));
          }}
        />
        {branch.condition ? (
          <div className="raf:flex raf:flex-col raf:gap-1.5">
            <span className="raf:text-xs raf:font-medium raf:text-muted-foreground">{labels.condition}</span>
            <ConditionEditor
              condition={branch.condition}
              error={fieldError(issues, 'condition', labels)}
              onChange={(condition, field) => update((b) => ({ ...b, condition }), `condition.${field}`)}
            />
          </div>
        ) : null}
        <DeleteButton id={branch.id} />
      </Body>
    </>
  );
}

function StepPanel({ step, issues }: { step: Step; issues: readonly ValidationIssue[] }) {
  const { dispatch, config } = useEditor();
  const { labels, registry, suggestions } = config;
  const kind = registry.get(step);
  const onChange = <S extends Step>(updater: (s: S) => S, field?: string) =>
    dispatch({
      type: 'updateStep',
      id: step.id,
      updater: updater as unknown as (s: Step) => Step,
      ...(field ? { field } : {}),
    });
  const captionError = fieldError(issues, 'caption', labels);
  const tone = STEP_TONES[step.kind] ?? STEP_TONES.custom ?? '';
  const formProps = { issues, labels, suggestions };

  let form: ReactNode = null;
  if (kind.Inspector) {
    const Custom = kind.Inspector;
    form = (
      <Custom step={step} onChange={onChange} labels={labels} issues={issues.map((i) => labels.issueMessage(i))} />
    );
  } else if (step.kind === 'approval') {
    form = <ApprovalForm step={step} onChange={(u, f) => onChange<ApprovalStep>(u, f)} {...formProps} />;
  } else if (step.kind === 'notification') {
    form = <NotificationForm step={step} onChange={(u, f) => onChange<NotificationStep>(u, f)} {...formProps} />;
  } else if (step.kind === 'task') {
    form = <TaskForm step={step} onChange={(u, f) => onChange<TaskStep>(u, f)} {...formProps} />;
  }

  return (
    <>
      <PanelHeader
        icon={kind.icon}
        tone={tone}
        kind={kind.label}
        title={step.caption || labels.untitled}
        issues={issues}
      />
      <Body>
        <GeneralIssues issues={issues} />
        <TextField
          label={labels.caption}
          value={step.caption}
          autoFocusKey="step"
          error={captionError}
          onChange={(caption) => onChange((s) => ({ ...s, caption }), 'caption')}
        />
        {form}
        <DeleteButton id={step.id} />
      </Body>
    </>
  );
}
