import { defineConfig } from '@playwright/test';
import {
  API_MAIL_ENV,
  E2E_DATABASE_URL,
  E2E_REDIS_URL,
  MAIL_SINK_SERVER,
} from './test/e2e/support/environment';

const PORT = Number(process.env.E2E_PORT ?? 3100);
const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: './test/e2e',
  globalSetup: './test/e2e/global-setup.ts',
  testMatch: '**/*.e2e.ts',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    extraHTTPHeaders: { accept: 'application/json' },
  },
  // Sobe a API buildada (pretest:e2e) numa porta dedicada, nunca reaproveita um servidor de dev.
  webServer: [
    {
      command: 'node dist/main.js',
      url: `http://127.0.0.1:${PORT}/health/live`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        NODE_ENV: 'test',
        PORT: String(PORT),
        LOG_LEVEL: 'silent',
        SWAGGER_ENABLED: 'true',
        RATE_LIMIT_MAX: '1000',
        AUTH_RATE_LIMIT_MAX: '1000',
        // Job de manutenção rápido para o E2E-04 enxergar a expiração em segundos.
        RESERVATION_MAINTENANCE_INTERVAL_MS: '1000',
        DATABASE_URL: E2E_DATABASE_URL,
        REDIS_URL: E2E_REDIS_URL,
        ...API_MAIL_ENV,
      },
    },
    MAIL_SINK_SERVER,
  ],
});
