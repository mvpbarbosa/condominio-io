import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'jsdom',
    include: ['test/unit/**/*.spec.{ts,tsx}'],
    setupFiles: ['test/unit/setup.ts'],
    // Os testes de formulário digitam campo a campo; com o hook de commit rodando typecheck, build
    // e as duas suítes na mesma máquina, passam dos 5 s padrão sem estarem errados.
    testTimeout: 20_000,
  },
});
