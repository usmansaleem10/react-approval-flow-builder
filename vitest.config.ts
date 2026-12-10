import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/index.ts', 'src/model/index.ts'],
      reporter: ['text-summary', 'text', 'html'],
      thresholds: {
        'src/model/**': { statements: 90, branches: 85, functions: 90, lines: 90 },
      },
    },
  },
});
