import { describe, expect, it } from 'vitest';

import { createPurchaseOrderFlow } from './examples.js';
import { parseFlow, parseFlowJson, serializeFlow } from './schema.js';
import { sampleFlow } from './test/fixtures.js';

describe('schema', () => {
  it('round-trips flows through JSON', () => {
    for (const flow of [sampleFlow(), createPurchaseOrderFlow()]) {
      const parsed = parseFlowJson(serializeFlow(flow));
      expect(parsed).toEqual({ ok: true, flow });
    }
  });

  it('accepts custom steps with JSON data', () => {
    const flow = {
      id: 'f',
      name: 'n',
      documentType: 'po',
      nodes: [
        {
          kind: 'stage',
          id: 's',
          title: 'S',
          steps: [
            {
              kind: 'custom',
              id: 'c',
              caption: 'Sign',
              type: 'sign',
              data: { signer: 'cfo', copies: [1, 2], meta: { a: null } },
            },
          ],
        },
      ],
    };
    expect(parseFlow(flow).ok).toBe(true);
  });

  it('reports precise paths for invalid input', () => {
    const result = parseFlow({
      id: 'f',
      name: 'n',
      documentType: 'po',
      nodes: [{ kind: 'stage', id: 's', title: 'S', steps: [{ kind: 'approval', id: 'a' }] }],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors[0]).toMatch(/^nodes\.0\.steps\.0\.caption/);
  });

  it('rejects unknown kinds and negative amounts', () => {
    expect(parseFlow({ id: 'f', name: 'n', documentType: 'po', nodes: [{ kind: 'loop', id: 'x' }] }).ok).toBe(false);
    const negative = {
      id: 'f',
      name: 'n',
      documentType: 'po',
      nodes: [
        {
          kind: 'decision',
          id: 'd',
          title: 'D',
          branches: [
            {
              id: 'b',
              label: 'B',
              condition: { field: 'amount', op: 'between', value: { min: -1, max: 5 } },
              sequence: [],
            },
          ],
        },
      ],
    };
    expect(parseFlow(negative).ok).toBe(false);
  });

  it('reports non-JSON and non-object input', () => {
    expect(parseFlowJson('{nope')).toMatchObject({ ok: false, errors: [expect.stringMatching(/^Not valid JSON/)] });
    expect(parseFlow(42)).toMatchObject({ ok: false, errors: [expect.stringMatching(/^flow:/)] });
  });
});
