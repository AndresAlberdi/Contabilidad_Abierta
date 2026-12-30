import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@ca/nucleo-contable': path.resolve(
        import.meta.dirname,
        'packages/nucleo-contable/src/index.ts',
      ),
      '@ca/conector-gobernanza': path.resolve(
        import.meta.dirname,
        'packages/conector-gobernanza/src/index.ts',
      ),
      '@ca/paquete-bo': path.resolve(import.meta.dirname, 'packages/paquete-bo/src/index.ts'),
    },
  },
  test: {
    environment: 'node',
    include: ['packages/**/*.test.ts', 'apps/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text', 'lcov'],
      include: ['packages/*/src/**/*.ts', 'apps/*/src/**/*.ts'],
      exclude: [
        '**/*.test.ts',
        '**/index.ts',
        '**/tipos.ts',
        'apps/api/src/main.ts',
        'apps/web/src/main.tsx',
        'apps/web/src/App.tsx',
        'apps/web/src/Login.tsx',
      ],
      thresholds: {
        lines: 70,
        functions: 70,
        branches: 70,
        statements: 70,
      },
    },
  },
});
