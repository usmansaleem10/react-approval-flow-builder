# React Approval Flow Builder

A visual, accessible editor for tree-shaped approval workflows: drag stages, approval steps and amount-based decisions onto a canvas, and get a validated policy you can export to your workflow engine.

![The builder with a purchase order policy routed by amount](docs/screenshots/light.png)

| Dark mode                                                         | Dragging a step from the palette                                                     |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| ![Dark mode](docs/screenshots/dark.png)                           | ![Mid-drag with the drop indicator inside a stage](docs/screenshots/drag.png)        |
| **Validation**                                                    | **White-label theme (compact, dark)**                                                |
| ![Issues panel and field errors](docs/screenshots/validation.png) | ![A brand theme applied through tokens only](docs/screenshots/theme-ledger-dark.png) |

Two packages, one repo:

| Package                                                              | What it is                                                                                                                                           |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`@usmansaleem10/approval-flow-core`](packages/approval-flow-core)   | The model in plain TypeScript: immutable tree operations, validation, Zod schemas and the amount-band adapter. No React, so it runs on a server too. |
| [`@usmansaleem10/react-approval-flow`](packages/react-approval-flow) | The React 19 builder UI: palette, canvas, inspector, drag and drop, undo/redo, theming.                                                              |

## Why

Approval policies are everywhere in procurement, HR and hospital administration: a purchase order below 5,000 needs the line manager, between 5,000 and 20,000 it also needs finance, above that the CFO. Leave requests go to the reporting line, then HR. These rules change often, and they are usually buried in configuration tables that only a developer can edit safely.

This builder lets the people who own the policy edit it as a picture, while the model underneath stays strict: every change is a pure, tested function, and the flow is validated as you type (overlapping amount bands, missing approvers, unreachable branches). The result can be exported as JSON, or as a flat list of amount bands for engines that work that way.

## Features

- **Hand-written tree layout.** Stages, decisions that split into side-by-side branches and rejoin, End nodes. Plain CSS flex with logical properties, no graph library.
- **Drag and drop with dnd-kit.** From the palette onto connectors and stages; reorder steps within and across stages; move whole stages and decisions with their subtree; reorder branches. Invalid targets show "not allowed" with a reason. Drag overlay, auto-scroll, and full keyboard dragging with screen-reader announcements.
- **Click alternatives for everything.** "+" on every connector, "Add step" in every stage, palette items insert after the selection.
- **Inspector** with forms per item: approver kind and refs (tag input), minimum approvals, SLA in hours, editable fields, notification channels, branch conditions with amount range inputs, and inline validation messages.
- **Validation** as you edit: issue count in the toolbar, badges on invalid items, click an issue to jump to it.
- **Undo/redo** for every change, with typing merged into one step.
- **Keyboard first.** Arrow keys move through the tree, Alt+Arrow moves the selected item, Delete removes (undoable), Enter opens the inspector, Cmd/Ctrl+Z and Shift+Cmd/Ctrl+Z.
- **Export JSON, import JSON, export amount bands** (or a typed error explaining why the flow cannot be expressed as bands).
- **Themeable and white-label ready.** Every visual value is a `--raf-*` CSS variable that falls back to your shadcn/ui tokens. Light, dark and system schemes, compact density, RTL.
- **Extensible.** Register your own step kinds with their own inspector form and validation; translate every string.

## Quick start

```sh
pnpm add @usmansaleem10/react-approval-flow
```

```tsx
import { FlowBuilder, createPurchaseOrderFlow, type Flow } from '@usmansaleem10/react-approval-flow';
import '@usmansaleem10/react-approval-flow/styles.css';

export function PolicyEditor({ initial, onSave }: { initial?: Flow; onSave: (flow: Flow) => void }) {
  return (
    <div style={{ height: 720 }}>
      <FlowBuilder defaultFlow={initial ?? createPurchaseOrderFlow()} onChange={onSave} currency="EUR" />
    </div>
  );
}
```

On the server, validate what the client sends with the core package alone:

```ts
import { parseFlow, validate, hasErrors } from '@usmansaleem10/approval-flow-core';

const parsed = parseFlow(await request.json());
if (!parsed.ok) return badRequest(parsed.errors);
const issues = validate(parsed.flow);
if (hasErrors(issues)) return unprocessable(issues);
```

Run the demo locally:

```sh
pnpm install
pnpm dev            # http://localhost:5173
```

The demo has three presets (purchase order by amount, leave request, empty), a theme switcher with three brand presets, dark mode, compact density and RTL. It saves the current flow in `localStorage`.

## Data model

```mermaid
classDiagram
  direction LR
  class Flow { id; name; documentType; nodes: Sequence }
  class Stage { kind: "stage"; title; steps: Step[] }
  class Decision { kind: "decision"; title; branches: Branch[] }
  class End { kind: "end" }
  class Branch { label; condition: Condition | null; sequence: Sequence }
  class Approval { kind: "approval"; caption; approver; minApprovals; slaMinutes; editableFields; allowIncrease }
  class Notification { kind: "notification"; caption; channel; to }
  class Task { kind: "task"; caption; action }
  class Custom { kind: "custom"; caption; type; data }
  Flow --> "0..*" Stage
  Flow --> "0..*" Decision
  Flow --> "0..1" End
  Decision --> "2..*" Branch
  Branch --> "0..*" Stage : sequence
  Stage --> "0..*" Approval
  Stage --> "0..*" Notification
  Stage --> "0..*" Task
  Stage --> "0..*" Custom
```

- A **sequence** is an array of nodes that run top to bottom. The flow's root is a sequence; so is every branch.
- A **decision** routes each request into exactly one branch. `condition: null` marks the single "Otherwise" branch. Branches rejoin after the decision.
- **End** terminates the sequence it is in, so it may only be the last node of a sequence.
- **Conditions** are a discriminated union on `op`: `between` (`{ min, max }`, half-open `[min, max)` so adjacent bands never overlap), `gte`, `lt`, `eq` and `in`, each with a correctly typed `value`.
- Everything is plain JSON with `readonly` types. Ids come from `crypto.randomUUID()`.

## Architecture

```
packages/approval-flow-core     pure model, no React
  types.ts        discriminated unions for nodes, steps, conditions; path types
  tree.ts         path addressing, lookup, traversal
  operations.ts   insert / move / remove / update, all immutable
  validate.ts     rules, returns issues with target ids and messages
  schema.ts       Zod schemas, parseFlow / parseFlowJson
  adapters/       amount-band adapter

packages/react-approval-flow    the UI
  state/          editor reducer, undo history, tree order, naming
  dnd/            drop rules (pure), collision strategy, keyboard coordinates, provider
  components/     toolbar, palette, canvas (tree layout), inspector, dialogs
  theme/ i18n/ registry/
apps/demo         Vite app that imports both packages by name
```

**Pure, immutable model with path addressing.** A node is addressed by an index path: `[2]` is the third root node, `[1, 0, 3]` is the fourth node in branch 0 of the decision at root index 1. Paths make every operation a straightforward recursive update that rebuilds only the spine from the root to the change and shares every other subtree, so snapshots are cheap and React can bail out by reference. Insertion and move targets are _gaps_ expressed in the coordinates of the tree before the change, which is exactly what a drop target knows; `moveNode` adjusts the target for the removal itself. Operations throw a typed `FlowOperationError`, and `canInsertNode` / `canMoveNode` explain why something is not allowed. The UI works with ids and resolves them to paths at the moment of the change, so stale paths never leak into state.

**Reducer and history.** The editor state is a `useReducer` over a small history of flow snapshots (`past`, `present`, `future`). Every edit is an action that calls one model function. Edits carry an optional field key; consecutive edits to the same field within a second merge into one undo step, so typing a caption is one undo, not twelve. Invalid actions leave the state unchanged.

**Drag and drop.** All drop rules live in `resolveDrop(flow, drag, drop)`, a pure function that returns a plan (insert, move, reorder, no-op) or a typed rejection; it is unit tested without a DOM. The dnd-kit layer is thin:

- Sensors: `PointerSensor` with a 4px activation distance (clicks still select) and `KeyboardSensor` (Space to lift and drop, Escape to cancel).
- Collision strategy: with a pointer, the _smallest_ droppable under the pointer wins, so a step row beats the stage around it. Incompatible targets are kept so the UI can show "not allowed"; targets inside the dragged subtree are ignored. With the keyboard, only compatible targets are considered and the closest centre wins.
- Keyboard coordinates: each arrow press jumps to the nearest compatible target in that direction (connectors for nodes, rows and stages for steps, sibling branches for branches).
- Steps and branches use `@dnd-kit/sortable` for in-place reordering animations; nodes use plain draggables onto connector drop slots.
- Announcements describe the item and target in words ("Approval "Finance review" is over the connector after Stage "Intake"").

**Hand-written tree layout.** The canvas is nested flex columns. A decision renders its branches in a row; each branch column draws its share of the split and rejoin bars with `::before` / `::after` pseudo-elements, using logical insets so the first column draws from its centre to the end and the last from the start to its centre. That makes the bars span exactly from the first to the last branch centre at any width, and flips correctly in RTL. Zoom uses CSS `zoom` so layout and scroll size stay correct; dnd-kit transforms are divided by the zoom factor so sortable animation tracks the pointer.

## Validation rules

| Rule                                                                                                                                                      | Severity |
| --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| A decision has at least two branches and exactly one "Otherwise" branch                                                                                   | error    |
| An approval step has at least one approver ref; minimum approvals is a whole number of at least 1 and, for a user list, not more than the number of users | error    |
| An approval step has an SLA greater than zero                                                                                                             | error    |
| End is the last node of its sequence                                                                                                                      | error    |
| A stage has at least one step                                                                                                                             | error    |
| Amount ranges on one decision do not overlap                                                                                                              | error    |
| Amount ranges cover from 0 without gaps (gaps fall through to "Otherwise")                                                                                | warning  |
| A `between` range is not empty; an `in` list is not empty                                                                                                 | error    |
| Notifications have recipients; background tasks have an action; steps have captions                                                                       | error    |
| Nodes after a decision whose branches all end are unreachable                                                                                             | warning  |
| Duplicate ids (imported JSON)                                                                                                                             | error    |
| Flow has a name; stages and branches have labels; the flow has at least one approval                                                                      | warning  |

Each issue carries a `code`, a `severity`, the `targetId` it is about, the enclosing `nodeId` for badges, and an English message. Custom step kinds add their own rules through the registry.

## Exporting to an amount-band approval engine

Many ERP and procurement back ends do not execute workflow trees. They store a flat policy: amount bands, each with an ordered list of approval steps, or "approve automatically". `toAmountBands(flow)` converts the common "route by amount" shape into that format:

```ts
import { toAmountBands, fromAmountBands } from '@usmansaleem10/approval-flow-core';

const result = toAmountBands(flow);
if (result.ok) {
  result.value.bands;
  // [{ amountMin: "0.00", amountMax: "5000.00", autoApprove: false,
  //    steps: [{ approverKind, approverRefs, minApprovals, caption, editableFields, allowIncrease, slaMinutes }] }, ...]
  result.skipped; // notification, task and custom steps, which the band model has no place for
} else {
  result.error; // { code: 'NOT_AN_AMOUNT_DECISION' | 'NESTED_DECISION' | 'OVERLAPPING_RANGES' | ..., message, nodeId }
}
```

- Supported shape: stages, then one decision on `amount`, then stages, optionally ending in End. Stages before the decision apply to every band; stages after it apply to every band whose branch does not end.
- The "Otherwise" branch becomes one band per amount range the other branches leave uncovered.
- A branch that ends with no approvals becomes `autoApprove: true`. A flow without a decision is a single band from 0.
- Amounts are decimal strings with two places.
- `fromAmountBands(policy)` builds a flow back (one decision; the open-ended top band becomes "Otherwise"). Round trips are tested both ways.
- Anything the band model cannot express returns a typed error with the node id, and the demo's "Export bands" dialog shows it with a "Show in flow" button.

## Theming

Import the stylesheet once. It contains no preflight and no unscoped element styles: utilities are prefixed (`raf:`), the reset is scoped to `.raf-root`, and Tailwind's theme is compiled by reference, so it does not collide with your own Tailwind build. Each value resolves in this order:

1. a `--raf-*` token you set (CSS, or the `theme` prop),
2. your app's shadcn/ui token (`--primary`, `--border`, `--radius`, ...), if defined,
3. the built-in palette for the active `colorScheme`.

So in a shadcn/ui app it matches your theme with zero configuration. Set `inheritHostTokens={false}` to ignore host tokens (for example, if your tokens use the older HSL-triplet format).

```tsx
<FlowBuilder
  theme={{ colorPrimary: 'oklch(0.55 0.11 185)', radius: '0.875rem' }}
  colorScheme="system"      // 'light' | 'dark' | 'system'
  density="compact"         // 'comfortable' | 'compact'
  dir="rtl"
  classNames={{ stage: 'my-stage', inspector: 'my-inspector' }}
/>

// or for every builder in a subtree
<ApprovalFlowThemeProvider theme={brand} colorScheme="dark">…</ApprovalFlowThemeProvider>
```

| Token (`theme` key)                       | CSS variable                                  | Falls back to                            |
| ----------------------------------------- | --------------------------------------------- | ---------------------------------------- |
| `colorBackground` / `colorForeground`     | `--raf-color-background` / `-foreground`      | `--background` / `--foreground`          |
| `colorCard` / `colorCardForeground`       | `--raf-color-card` / `-card-foreground`       | `--card` / `--card-foreground`           |
| `colorPopover` / `colorPopoverForeground` | `--raf-color-popover` / `-popover-foreground` | `--popover` / `--popover-foreground`     |
| `colorMuted` / `colorMutedForeground`     | `--raf-color-muted` / `-muted-foreground`     | `--muted` / `--muted-foreground`         |
| `colorAccent` / `colorAccentForeground`   | `--raf-color-accent` / `-accent-foreground`   | `--accent` / `--accent-foreground`       |
| `colorPrimary` / `colorPrimaryForeground` | `--raf-color-primary` / `-primary-foreground` | `--primary` / `--primary-foreground`     |
| `colorBorder`, `colorInput`, `colorRing`  | `--raf-color-border`, `-input`, `-ring`       | `--border`, `--input`, `--ring`          |
| `colorDanger`                             | `--raf-color-danger`                          | `--destructive`                          |
| `colorSuccess`, `colorWarning`            | `--raf-color-success`, `-warning`             | built-in                                 |
| `colorCanvas`, `colorConnector`           | `--raf-color-canvas`, `-connector`            | built-in, `--raf-color-border`           |
| `radius`                                  | `--raf-radius`                                | `--radius`                               |
| `fontSans`, `fontMono`, `fontSize`        | `--raf-font-sans`, `-font-mono`, `-font-size` | `--font-sans`, system stacks, 14px       |
| `shadowCard`, `shadowPop`                 | `--raf-shadow-card`, `-shadow-pop`            | built-in                                 |
| `connectorWidth`, `connectorLength`       | `--raf-connector-width`, `-connector-length`  | 1.5px, 2.75rem                           |
| `stageWidth`, `stepMinHeight`             | `--raf-stage-width`, `-step-min-height`       | 18rem, 2.75rem                           |
| `density`                                 | `--raf-density`                               | 1 (0.8 when compact); scales all spacing |

`lightTheme` and `darkTheme` are exported as complete presets. `classNames` accepts `root`, `toolbar`, `palette`, `paletteItem`, `canvas`, `stage`, `step`, `decision`, `branch`, `connector`, `insertButton`, `end`, `inspector` and `dialog`.

## Extending

**Custom step kinds** are the main extension point. A host app registers its own kind with defaults, a row summary, an inspector form and validation; it appears in the palette, the "Add step" menus, the canvas and the issues list.

```tsx
import { defineCustomStepKind, FlowBuilder } from '@usmansaleem10/react-approval-flow';

const collectQuotes = defineCustomStepKind<{ minQuotes: number }>({
  type: 'collect_quotes',
  label: 'Collect quotes',
  description: 'Ask suppliers for competing quotes',
  defaults: { minQuotes: 3 },
  summary: (data) => `${data.minQuotes} quotes`,
  validate: (data) => (data.minQuotes < 1 ? ['Ask for at least one quote.'] : []),
  Inspector: ({ step, onChange }) => (
    <input
      type="number"
      value={step.data.minQuotes}
      onChange={(e) => onChange((s) => ({ ...s, data: { minQuotes: Number(e.target.value) } }), 'minQuotes')}
    />
  ),
});

<FlowBuilder stepKinds={[collectQuotes]} />;
```

Custom steps are stored as `{ kind: 'custom', type, caption, data }` with JSON `data`, so they survive export, import and the Zod schema. Passing an entry with a built-in key (`approval`, `notification`, `task`) overrides its label, icon, summary or row rendering (`renderContent`). `renderNodeExtras(node)` adds content to stage headers and decision labels, and `toolbarEnd` adds content to the toolbar.

**Strings.** Every string comes from `labels`; pass a partial object to translate or reword (`issueMessage(issue)` lets you translate validation messages by `issue.code`). `defaultLabels` is exported.

**Headless use.** `editorReducer`, `createEditorState`, the history helpers and `resolveDrop` are exported, as is the whole core package, if you want to build a different UI on the same model.

**Imperative API.** `ref.current.setFlow(flow)` loads a flow as one undoable change; `getFlow`, `undo` and `redo` are there too.

## Accessibility

- The canvas is an ARIA `tree`: stages, steps, decisions, branches and End are `treeitem`s with `aria-level`, `aria-selected`, `aria-expanded`, `aria-posinset` / `aria-setsize` and concise labels. One roving tab stop; focus follows selection and is restored after moves and deletes.
- Arrow keys, Home and End navigate (mirrored in RTL); Alt+Arrow moves; Delete removes with undo instead of a confirm dialog; Enter moves focus into the inspector.
- Keyboard dragging (Space, arrows, Space or Escape) with instructions and spoken announcements for pick-up, target, drop and cancel. Every drag has a click alternative.
- Every icon-only control has an `aria-label` and a tooltip. Form fields have labels, hints and errors linked with `aria-describedby` and `aria-invalid`.
- 44px touch targets on coarse pointers, visible focus rings, `prefers-reduced-motion` respected, logical CSS properties throughout and `dir="auto"` on user text for RTL.

## Testing

| Suite                                                                      | What it covers                                                                                                                                                                                                                                                                                                        |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Core unit tests (Vitest)                                                   | Every model operation (with frozen inputs to prove immutability), path utilities, every validation rule, the schema, and the band adapter including round trips and every error code. Coverage on the core package: 99% statements, 96% branches.                                                                     |
| React unit and component tests (Vitest, React Testing Library, user-event) | Reducer, history merging, tree order, drop rules, registry, tokens; and the full builder: tree semantics, palette insert by click, inspector edits and field errors, keyboard navigation and moves, delete with undo/redo, validation badges and the issues panel, custom step kinds, theming and the imperative API. |
| End to end (Playwright, real pointer events)                               | Drag an Approval step from the palette into a stage, drag a stage below the decision, reorder branches, not-allowed feedback, keyboard drag, keyboard editing with undo, band export and its error, persistence.                                                                                                      |

```sh
pnpm test          # unit + component tests with coverage
pnpm test:e2e      # Playwright against the built demo
pnpm screenshots   # regenerate docs/screenshots
```

CI runs formatting, lint (typescript-eslint strict-type-checked, react-hooks), typecheck, tests, builds, `pnpm pack` with publint and arethetypeswrong on the tarballs, size budgets (size-limit) and Playwright.

## Releasing

Versioning uses [Changesets](https://github.com/changesets/changesets). Add a changeset with `pnpm changeset`; on merge to `main` the release workflow opens a "Version packages" pull request, and merging that publishes both packages to npm with provenance (needs an `NPM_TOKEN` secret). The npm scope appears in many files; `node scripts/rename-scope.mjs @your-scope` changes it everywhere.

## Trade-offs

- **The builder owns its state** (`defaultFlow` + `onChange`) rather than being fully controlled. Undo history and controlled props fight each other; an imperative `setFlow` covers loading flows from outside.
- **Every edit re-renders the canvas.** Structural sharing keeps updates cheap and flows of a few hundred nodes stay responsive, but there is no virtualisation for very large trees.
- **One decision kind.** Conditions are a fixed set of operators; there is no expression language or parallel ("all of") branching yet.
- **ESM only**, React 19 only.
- **Branches are positioned by layout, not measured.** That keeps connectors pixel-exact and RTL-safe, but there is no free-form canvas, by design.

## Roadmap

- Generate a flow from a plain-English policy ("orders above 20k need the CFO") with an LLM, validated by the same schema and rules before it reaches the canvas.
- Parallel approval groups and "any of / all of" stages.
- Simulation: enter a sample request and highlight the path and approvers it would take.
- Collapsible branches and a minimap for large flows.
- More adapters (BPMN export, approval matrices).

## License

MIT © Muhammad Usman Saleem
