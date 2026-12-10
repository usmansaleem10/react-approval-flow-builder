# @usmansaleem10/react-approval-flow

A visual, accessible, themeable React 19 editor for tree-shaped approval workflows. Part of [React Approval Flow Builder](https://github.com/usmansaleem10/react-approval-flow-builder).

```sh
pnpm add @usmansaleem10/react-approval-flow
```

```tsx
import { FlowBuilder, createPurchaseOrderFlow } from '@usmansaleem10/react-approval-flow';
import '@usmansaleem10/react-approval-flow/styles.css';

<div style={{ height: 720 }}>
  <FlowBuilder defaultFlow={createPurchaseOrderFlow()} onChange={(flow) => save(flow)} />
</div>;
```

- Drag and drop (dnd-kit) with keyboard support and announcements, plus click alternatives.
- Undo/redo, validation badges, JSON import/export and amount-band export.
- Scoped, prefixed CSS: no preflight, no collisions with your Tailwind build. Every value is a `--raf-*` variable that falls back to your shadcn/ui tokens.
- `theme`, `colorScheme`, `density`, `dir`, `classNames` and `labels` props; custom step kinds via `defineCustomStepKind`.

Peer dependencies: `react` and `react-dom` ^19. See the [main README](https://github.com/usmansaleem10/react-approval-flow-builder#readme) for theming tokens, extension points and accessibility notes. MIT licensed.
