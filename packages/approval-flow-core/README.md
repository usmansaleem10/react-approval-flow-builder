# @usmansaleem10/approval-flow-core

The framework-free model behind [React Approval Flow Builder](https://github.com/usmansaleem10/react-approval-flow-builder): tree-shaped approval workflows (stages, approval steps, amount decisions, branches) as plain, immutable JSON.

- Pure operations: `insertNode`, `moveNode`, `removeNode`, `insertStep`, `moveStep`, `addBranch`, `moveBranch`, `updateNode`, ...
- `validate(flow)`: structural, approval and amount-range rules, returned as issues with target ids.
- Zod schemas and `parseFlow` / `parseFlowJson` for untrusted input.
- `toAmountBands` / `fromAmountBands`: export to and import from amount-band approval engines, with typed errors.

No React, ESM only, runs in Node and the browser.

```ts
import { createPurchaseOrderFlow, validate, toAmountBands } from '@usmansaleem10/approval-flow-core';

const flow = createPurchaseOrderFlow();
validate(flow); // []
toAmountBands(flow); // { ok: true, value: { bands: [...] }, skipped: [...] }
```

See the [main README](https://github.com/usmansaleem10/react-approval-flow-builder#readme) for the data model, validation rules and adapter details. MIT licensed.
