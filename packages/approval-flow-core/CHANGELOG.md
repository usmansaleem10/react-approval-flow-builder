# @usmansaleem10/approval-flow-core

## 0.1.0

### Minor Changes

- Initial release.
  - Immutable flow model (stages, approval / notification / task / custom steps, decisions, branches, End) with index-path addressing.
  - Pure operations: insert, move, remove and update for nodes, steps and branches.
  - `validate()` with structural, approval and amount-range rules.
  - Zod schemas and `parseFlowJson()` for untrusted input.
  - `toAmountBands()` / `fromAmountBands()` adapter for amount-band approval engines, with typed errors.
