import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { conditions: ['source'] },
  test: {
    projects: [
      {
        resolve: { conditions: ['source'] },
        test: {
          name: 'core',
          environment: 'node',
          include: ['packages/approval-flow-core/src/**/*.test.ts'],
        },
      },
      {
        plugins: [react()],
        resolve: { conditions: ['source'] },
        test: {
          name: 'react',
          environment: 'jsdom',
          include: ['packages/react-approval-flow/src/**/*.test.{ts,tsx}'],
          setupFiles: ['packages/react-approval-flow/src/test/setup.ts'],
          css: false,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**/*.{ts,tsx}'],
      exclude: ['**/*.test.{ts,tsx}', '**/test/**', '**/index.ts'],
      reporter: ['text-summary', 'text', 'html', 'json-summary'],
      thresholds: {
        'packages/approval-flow-core/src/**': { statements: 90, branches: 85, functions: 90, lines: 90 },
      },
    },
  },
});
