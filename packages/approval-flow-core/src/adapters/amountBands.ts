/**
 * Adapter for amount-band approval engines.
 *
 * Many procurement and ERP back ends do not run arbitrary workflow trees. They
 * store a flat policy: a list of amount bands, each with an ordered list of
 * approval steps (or "approve automatically"). This adapter converts between
 * that shape and a {@link Flow}, and returns a typed error for flows the band
 * model cannot express instead of silently dropping logic.
 *
 * Supported flow shape (the common "route by amount" policy):
 *
 *   [stages...] → [one decision on amount] → [stages...] → (End)
 *
 * - Stages before the decision apply to every band (prepended).
 * - Stages after the decision apply to every band whose branch does not end
 *   with an End node (appended).
 * - The default ("Otherwise") branch covers every amount the other branches
 *   leave uncovered; each uncovered range becomes its own band.
 * - A flow without any decision exports as a single band from 0 upwards.
 * - Notification and task steps have no equivalent in the band model; they
 *   are skipped and reported in `skipped`.
 */
import { type AmountRange, amountRange, analyzeRanges, conditionForRange, formatRange } from '../conditions.js';
import { createApprovalStep, createBranch, createDecision, createEnd, createFlow, createStage } from '../factories.js';
import type { ApprovalStep, ApproverKind, Branch, DecisionNode, Flow, FlowNode, Sequence, Step } from '../types.js';

export interface AmountBandStep {
  readonly approverKind: ApproverKind;
  readonly approverRefs: readonly string[];
  readonly minApprovals: number;
  readonly caption: string;
  readonly editableFields: readonly string[];
  readonly allowIncrease: boolean;
  readonly slaMinutes: number;
}

export interface AmountBand {
  /** Inclusive lower bound, a decimal string with two places, e.g. "5000.00". */
  readonly amountMin: string;
  /** Exclusive upper bound, or `null` for "and above". */
  readonly amountMax: string | null;
  /** True when the band has no approval steps and requests are approved immediately. */
  readonly autoApprove: boolean;
  readonly steps: readonly AmountBandStep[];
}

export interface AmountBandPolicy {
  readonly bands: readonly AmountBand[];
}

export type AmountBandsErrorCode =
  | 'MULTIPLE_DECISIONS'
  | 'NESTED_DECISION'
  | 'NOT_AN_AMOUNT_DECISION'
  | 'DEFAULT_BRANCH_COUNT'
  | 'INVALID_RANGE'
  | 'OVERLAPPING_RANGES'
  | 'INVALID_BANDS';

export interface AmountBandsError {
  readonly code: AmountBandsErrorCode;
  readonly message: string;
  /** The node that cannot be expressed, when there is one. */
  readonly nodeId: string | null;
}

export interface SkippedStep {
  readonly stepId: string;
  readonly kind: Exclude<Step['kind'], 'approval'>;
  readonly caption: string;
}

export type AmountBandsResult =
  | { readonly ok: true; readonly value: AmountBandPolicy; readonly skipped: readonly SkippedStep[] }
  | { readonly ok: false; readonly error: AmountBandsError };

const fail = (code: AmountBandsErrorCode, message: string, nodeId: string | null = null) =>
  ({ ok: false, error: { code, message, nodeId } }) as const;

// ---------------------------------------------------------------------------
// Flow → bands
// ---------------------------------------------------------------------------

export function toAmountBands(flow: Flow): AmountBandsResult {
  const root = flow.nodes;
  const decisions = root.filter((n): n is DecisionNode => n.kind === 'decision');
  if (decisions.length > 1) {
    return fail(
      'MULTIPLE_DECISIONS',
      'The band model supports a single amount decision; this flow has several in a row.',
      decisions[1]?.id ?? null,
    );
  }

  const skipped: SkippedStep[] = [];
  const collect = (seq: Sequence): AmountBandStep[] => collectApprovals(seq, skipped);
  const decision = decisions[0];

  if (!decision) {
    const steps = collect(root);
    return { ok: true, value: { bands: [band({ min: 0, max: null }, steps)] }, skipped };
  }

  const decisionIndex = root.indexOf(decision);
  const prelude = collect(root.slice(0, decisionIndex));
  const branchError = checkDecision(decision);
  if (branchError) return branchError;

  // Collect per-branch steps in branch order, then the shared postlude, so `skipped` reads top to bottom.
  const perBranch = decision.branches.map((branch) => ({
    branch,
    steps: collect(branch.sequence),
    terminated: branch.sequence[branch.sequence.length - 1]?.kind === 'end',
  }));
  const postlude = collect(root.slice(decisionIndex + 1));

  const ranged = decision.branches.flatMap((b) => {
    const range = amountRange(b.condition);
    return range ? [{ id: b.id, range }] : [];
  });
  const { overlaps, gaps, tail } = analyzeRanges(ranged);
  const overlap = overlaps[0];
  if (overlap) {
    return fail(
      'OVERLAPPING_RANGES',
      `Branches overlap at ${formatRange(overlap.range)}; bands must not overlap.`,
      decision.id,
    );
  }
  const defaultRanges = tail ? [...gaps, tail] : gaps;

  const bands: { range: AmountRange; band: AmountBand }[] = [];
  for (const { branch, steps, terminated } of perBranch) {
    const all = [...prelude, ...steps, ...(terminated ? [] : postlude)];
    const ranges = branch.condition ? [amountRange(branch.condition) as AmountRange] : defaultRanges;
    for (const range of ranges) bands.push({ range, band: band(range, all) });
  }
  bands.sort((a, b) => a.range.min - b.range.min);
  return { ok: true, value: { bands: bands.map((b) => b.band) }, skipped };
}

function checkDecision(decision: DecisionNode): { ok: false; error: AmountBandsError } | null {
  const defaults = decision.branches.filter((b) => b.condition === null).length;
  if (defaults !== 1) {
    return fail(
      'DEFAULT_BRANCH_COUNT',
      `The amount decision needs exactly one "Otherwise" branch (found ${defaults}).`,
      decision.id,
    );
  }
  for (const branch of decision.branches) {
    if (branch.condition === null) continue;
    const range = amountRange(branch.condition);
    if (!range) {
      return fail(
        'NOT_AN_AMOUNT_DECISION',
        `Branch "${branch.label}" tests "${branch.condition.field}"; bands can only split on amount.`,
        decision.id,
      );
    }
    if (range.max !== null && range.max <= range.min) {
      return fail('INVALID_RANGE', `Branch "${branch.label}" has an empty amount range.`, decision.id);
    }
    const nested = branch.sequence.find((n) => n.kind === 'decision');
    if (nested) {
      return fail('NESTED_DECISION', 'Decisions inside a band cannot be expressed as bands.', nested.id);
    }
  }
  const defaultBranch = decision.branches.find((b) => b.condition === null);
  const nested = defaultBranch?.sequence.find((n) => n.kind === 'decision');
  if (nested) return fail('NESTED_DECISION', 'Decisions inside a band cannot be expressed as bands.', nested.id);
  return null;
}

function collectApprovals(seq: Sequence, skipped: SkippedStep[]): AmountBandStep[] {
  const out: AmountBandStep[] = [];
  for (const node of seq) {
    if (node.kind !== 'stage') continue;
    for (const step of node.steps) {
      if (step.kind === 'approval') out.push(toBandStep(step));
      else skipped.push({ stepId: step.id, kind: step.kind, caption: step.caption });
    }
  }
  return out;
}

function toBandStep(step: ApprovalStep): AmountBandStep {
  return {
    approverKind: step.approver.kind,
    approverRefs: [...step.approver.refs],
    minApprovals: step.minApprovals,
    caption: step.caption,
    editableFields: [...step.editableFields],
    allowIncrease: step.allowIncrease,
    slaMinutes: step.slaMinutes,
  };
}

function band(range: AmountRange, steps: AmountBandStep[]): AmountBand {
  return {
    amountMin: toMoney(range.min),
    amountMax: range.max === null ? null : toMoney(range.max),
    autoApprove: steps.length === 0,
    steps,
  };
}

/** Formats an amount as a fixed two-decimal string without floating point surprises. */
export function toMoney(value: number): string {
  return (Math.round(value * 100) / 100).toFixed(2);
}

// ---------------------------------------------------------------------------
// Bands → flow
// ---------------------------------------------------------------------------

export interface FromAmountBandsOptions {
  readonly name?: string;
  readonly documentType?: string;
  readonly currency?: string;
  readonly locale?: string;
}

const MONEY = /^\d+(\.\d{1,2})?$/;

export type FromAmountBandsResult =
  | { readonly ok: true; readonly flow: Flow }
  | { readonly ok: false; readonly error: AmountBandsError };

/**
 * Builds a flow from a band policy: one amount decision with a branch per band
 * (the open-ended top band becomes the "Otherwise" branch). A single band
 * becomes a flow without a decision.
 */
export function fromAmountBands(
  policy: AmountBandPolicy,
  options: FromAmountBandsOptions = {},
): FromAmountBandsResult {
  const parsed: { range: AmountRange; band: AmountBand }[] = [];
  for (const [i, b] of policy.bands.entries()) {
    if (!MONEY.test(b.amountMin) || (b.amountMax !== null && !MONEY.test(b.amountMax))) {
      return fail('INVALID_BANDS', `Band ${i + 1} has an amount that is not a decimal string.`);
    }
    if (b.autoApprove !== (b.steps.length === 0)) {
      return fail(
        'INVALID_BANDS',
        `Band ${i + 1}: autoApprove must be true exactly when the band has no steps.`,
      );
    }
    const range = { min: Number(b.amountMin), max: b.amountMax === null ? null : Number(b.amountMax) };
    if (range.max !== null && range.max <= range.min) {
      return fail('INVALID_BANDS', `Band ${i + 1} has an empty amount range.`);
    }
    parsed.push({ range, band: b });
  }
  parsed.sort((a, b) => a.range.min - b.range.min);

  let reached = 0;
  for (const [i, { range }] of parsed.entries()) {
    if (range.min !== reached) {
      return fail(
        'INVALID_BANDS',
        range.min > reached ? `Bands leave a gap from ${toMoney(reached)}.` : `Bands overlap at ${toMoney(range.min)}.`,
      );
    }
    if (range.max === null && i !== parsed.length - 1) {
      return fail('INVALID_BANDS', 'Only the highest band may be open-ended.');
    }
    reached = range.max ?? Number.POSITIVE_INFINITY;
  }
  if (parsed.length === 0 || Number.isFinite(reached)) {
    return fail('INVALID_BANDS', 'Bands must start at 0.00 and the highest band must be open-ended.');
  }

  const meta = { name: options.name ?? 'Imported policy', documentType: options.documentType ?? 'purchase_order' };
  const format = { ...(options.currency ? { currency: options.currency } : {}), ...(options.locale ? { locale: options.locale } : {}) };

  const only = parsed[0];
  if (parsed.length === 1 && only) {
    return { ok: true, flow: createFlow({ ...meta, nodes: bandSequence(only.band, 'Approvals') }) };
  }

  const branches: Branch[] = parsed.map(({ range, band: b }, i) => {
    const label = formatRange(range, format);
    const isTop = i === parsed.length - 1;
    return createBranch({
      label,
      condition: isTop ? null : conditionForRange(range),
      sequence: bandSequence(b, `Approvals ${label}`),
    });
  });
  const decision: FlowNode = createDecision({ title: 'Amount', branches });
  return { ok: true, flow: createFlow({ ...meta, nodes: [decision] }) };
}

function bandSequence(b: AmountBand, title: string): FlowNode[] {
  if (b.autoApprove) return [createEnd()];
  const steps = b.steps.map((s) =>
    createApprovalStep({
      caption: s.caption,
      approver: { kind: s.approverKind, refs: [...s.approverRefs] },
      minApprovals: s.minApprovals,
      slaMinutes: s.slaMinutes,
      editableFields: [...s.editableFields],
      allowIncrease: s.allowIncrease,
    }),
  );
  return [createStage({ title, steps })];
}
