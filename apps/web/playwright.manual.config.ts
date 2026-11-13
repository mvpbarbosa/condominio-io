import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';

// Gera as capturas e os GIFs do manual do usuário (docs/manual) na mesma pilha do E2E: API buildada,
// Next em produção e a caixa de email de teste. Não roda nos hooks nem no CI.
export default defineConfig({
  ...base,
  testDir: './test/manual',
  testMatch: '**/*.manual.ts',
  globalSetup: './test/manual/global-setup.ts',
  retries: 0,
  timeout: 300_000,
  outputDir: './test-results/manual',
  reporter: [['list']],
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
  ],
});
