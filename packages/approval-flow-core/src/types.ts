/**
 * The approval flow data model.
 *
 * A flow is a tree. Its root is a {@link Sequence}: nodes that run top to bottom.
 * A {@link DecisionNode} splits into branches, each with its own sequence, and the
 * branches rejoin after the decision. An {@link EndNode} terminates the sequence it is in.
 *
 * Every value is plain, serialisable JSON and is treated as immutable: all model
 * functions return new objects and never mutate their input.
 */

export interface Flow {
  readonly id: string;
  readonly name: string;
  /** The kind of document this policy approves, e.g. "purchase_order". */
  readonly documentType: string;
  readonly nodes: Sequence;
}

/** Nodes executed top to bottom. */
export type Sequence = readonly FlowNode[];

export type FlowNode = StageNode | DecisionNode | EndNode;
export type NodeKind = FlowNode['kind'];

/** A group of steps that run in order. */
export interface StageNode {
  readonly kind: 'stage';
  readonly id: string;
  readonly title: string;
  readonly steps: readonly Step[];
}

/** Routes the request into exactly one branch, then continues after the decision. */
export interface DecisionNode {
  readonly kind: 'decision';
  readonly id: string;
  readonly title: string;
  readonly branches: readonly Branch[];
}

export interface Branch {
  readonly id: string;
  readonly label: string;
  /** `null` marks the default ("otherwise") branch. A decision has exactly one. */
  readonly condition: Condition | null;
  readonly sequence: Sequence;
}

/** Terminates the sequence it is in. Only valid as the last node of a sequence. */
export interface EndNode {
  readonly kind: 'end';
  readonly id: string;
}

// ---------------------------------------------------------------------------
// Steps
// ---------------------------------------------------------------------------

export type Step = ApprovalStep | NotificationStep | TaskStep | CustomStep;
export type BuiltInStepKind = Exclude<StepKind, 'custom'>;
export type StepKind = Step['kind'];

export const APPROVER_KINDS = [
  'role',
  'department_role',
  'user_list',
  'reporting_line',
  'authority_band',
] as const;
export type ApproverKind = (typeof APPROVER_KINDS)[number];

export interface Approver {
  readonly kind: ApproverKind;
  /** Role keys, user ids, band codes... interpreted according to `kind`. */
  readonly refs: readonly string[];
}

export interface ApprovalStep {
  readonly kind: 'approval';
  readonly id: string;
  readonly caption: string;
  readonly approver: Approver;
  /** How many of the resolved approvers must approve. */
  readonly minApprovals: number;
  /** Time allowed before the step escalates. */
  readonly slaMinutes: number;
  /** Document fields the approver may edit while approving. */
  readonly editableFields: readonly string[];
  /** Whether the approver may increase amounts (decreases are always allowed). */
  readonly allowIncrease: boolean;
}

export const NOTIFICATION_CHANNELS = ['email', 'sms', 'in_app'] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export interface NotificationStep {
  readonly kind: 'notification';
  readonly id: string;
  readonly caption: string;
  readonly channel: NotificationChannel;
  readonly to: readonly string[];
}

/** A background action such as "Reserve budget". */
export interface TaskStep {
  readonly kind: 'task';
  readonly id: string;
  readonly caption: string;
  readonly action: string;
}

/** Any JSON-serialisable value. */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

/**
 * A host-defined step kind (e.g. "Sign contract", "Request a quote").
 * `type` names the registered kind; `data` holds its own fields. The React
 * builder renders and edits it through its step-kind registry.
 */
export interface CustomStep {
  readonly kind: 'custom';
  readonly id: string;
  readonly caption: string;
  readonly type: string;
  readonly data: { readonly [key: string]: JsonValue };
}

// ---------------------------------------------------------------------------
// Conditions
// ---------------------------------------------------------------------------

/** Well-known fields; any other document field name is allowed too. */
export type ConditionField = 'amount' | 'department' | 'priority' | (string & {});

/** `[min, max)`: min inclusive, max exclusive, so adjacent bands never overlap. */
export interface BetweenCondition {
  readonly field: ConditionField;
  readonly op: 'between';
  readonly value: { readonly min: number; readonly max: number };
}
export interface GteCondition {
  readonly field: ConditionField;
  readonly op: 'gte';
  readonly value: number;
}
export interface LtCondition {
  readonly field: ConditionField;
  readonly op: 'lt';
  readonly value: number;
}
export interface EqCondition {
  readonly field: ConditionField;
  readonly op: 'eq';
  readonly value: string | number;
}
export interface InCondition {
  readonly field: ConditionField;
  readonly op: 'in';
  readonly value: readonly string[];
}

export type Condition = BetweenCondition | GteCondition | LtCondition | EqCondition | InCondition;
export type ConditionOp = Condition['op'];

// ---------------------------------------------------------------------------
// Addressing
// ---------------------------------------------------------------------------

/**
 * Index path to a sequence. `[]` is the root sequence; each following pair
 * `[nodeIndex, branchIndex]` descends into a branch of a decision.
 *
 * @example [2, 1] → the sequence of branch 1 of the decision at root index 2
 */
export type SequencePath = readonly number[];

/**
 * Index path to a node (or, for insertions, to a gap): a {@link SequencePath}
 * followed by the index inside that sequence. Always has odd length.
 *
 * Used as an insertion point, the last index is a gap in `0..sequence.length`.
 */
export type NodePath = readonly number[];

/** Address of a step: the stage's {@link NodePath} plus the index in `steps`. */
export interface StepPath {
  readonly stage: NodePath;
  readonly index: number;
}

/** Anything the editor can select. */
export type ItemKind = 'node' | 'step' | 'branch';
