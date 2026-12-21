import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@ca/nucleo-contable': path.resolve(
        import.meta.dirname,
        '../../packages/nucleo-contable/src/index.ts',
      ),
      '@ca/conector-gobernanza': path.resolve(
        import.meta.dirname,
        '../../packages/conector-gobernanza/src/index.ts',
      ),
      '@ca/paquete-bo': path.resolve(import.meta.dirname, '../../packages/paquete-bo/src/index.ts'),
    },
  },
  server: {
    port: 5173,
  },
});
