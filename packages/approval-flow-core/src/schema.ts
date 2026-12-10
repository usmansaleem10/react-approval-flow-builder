/**
 * Runtime schema for flows, used to parse untrusted JSON (imports, storage).
 * The static types in `types.ts` are the source of truth; the `satisfies`
 * checks below make the compiler fail if the two ever drift apart.
 */
import { z } from 'zod';

import {
  APPROVER_KINDS,
  NOTIFICATION_CHANNELS,
  type Branch,
  type Condition,
  type Flow,
  type FlowNode,
  type JsonValue,
  type Step,
} from './types.js';

const id = z.string().min(1);
const field = z.string().min(1);
const amount = z.number().finite().nonnegative();

const jsonSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number().finite(),
    z.boolean(),
    z.null(),
    z.array(jsonSchema),
    z.record(z.string(), jsonSchema),
  ]),
);

export const conditionSchema = z.discriminatedUnion('op', [
  z.object({ field, op: z.literal('between'), value: z.object({ min: amount, max: amount }) }),
  z.object({ field, op: z.literal('gte'), value: z.number().finite() }),
  z.object({ field, op: z.literal('lt'), value: z.number().finite() }),
  z.object({ field, op: z.literal('eq'), value: z.union([z.string(), z.number().finite()]) }),
  z.object({ field, op: z.literal('in'), value: z.array(z.string()) }),
]);

export const stepSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('approval'),
    id,
    caption: z.string(),
    approver: z.object({ kind: z.enum(APPROVER_KINDS), refs: z.array(z.string()) }),
    minApprovals: z.number().int(),
    slaMinutes: z.number().finite(),
    editableFields: z.array(z.string()),
    allowIncrease: z.boolean(),
  }),
  z.object({
    kind: z.literal('notification'),
    id,
    caption: z.string(),
    channel: z.enum(NOTIFICATION_CHANNELS),
    to: z.array(z.string()),
  }),
  z.object({ kind: z.literal('task'), id, caption: z.string(), action: z.string() }),
  z.object({
    kind: z.literal('custom'),
    id,
    caption: z.string(),
    type: z.string().min(1),
    data: z.record(z.string(), jsonSchema),
  }),
]);

const stageSchema = z.object({
  kind: z.literal('stage'),
  id,
  title: z.string(),
  steps: z.array(stepSchema),
});

const endSchema = z.object({ kind: z.literal('end'), id });

export const branchSchema: z.ZodType<Branch> = z.lazy(() =>
  z.object({
    id,
    label: z.string(),
    condition: conditionSchema.nullable(),
    sequence: z.array(nodeSchema),
  }),
);

const decisionSchema = z.object({
  kind: z.literal('decision'),
  id,
  title: z.string(),
  branches: z.array(branchSchema),
});

export const nodeSchema: z.ZodType<FlowNode> = z.lazy(() =>
  z.discriminatedUnion('kind', [stageSchema, decisionSchema, endSchema]),
);

export const flowSchema = z.object({
  id,
  name: z.string(),
  documentType: z.string(),
  nodes: z.array(nodeSchema),
});

// Compile-time drift checks between the schema and the hand-written types.
type Parsed<S extends z.ZodType> = z.output<S>;
const _conditionMatches = (c: Parsed<typeof conditionSchema>): Condition => c;
const _stepMatches = (s: Parsed<typeof stepSchema>): Step => s;
const _flowMatches = (f: Parsed<typeof flowSchema>): Flow => f;
void _conditionMatches;
void _stepMatches;
void _flowMatches;

export type ParseResult =
  | { readonly ok: true; readonly flow: Flow }
  | { readonly ok: false; readonly errors: readonly string[] };

/** Parses unknown input (e.g. `JSON.parse` output) into a {@link Flow}. Never throws. */
export function parseFlow(input: unknown): ParseResult {
  const result = flowSchema.safeParse(input);
  if (result.success) return { ok: true, flow: result.data };
  return {
    ok: false,
    errors: result.error.issues.map((issue) => {
      const where = issue.path.length > 0 ? issue.path.join('.') : 'flow';
      return `${where}: ${issue.message}`;
    }),
  };
}

/** Parses a JSON string into a {@link Flow}. Never throws. */
export function parseFlowJson(json: string): ParseResult {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch (error) {
    return { ok: false, errors: [`Not valid JSON: ${error instanceof Error ? error.message : String(error)}`] };
  }
  return parseFlow(data);
}

export function serializeFlow(flow: Flow): string {
  return JSON.stringify(flow, null, 2);
}
