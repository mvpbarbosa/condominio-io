import { defineConfig, devices } from '@playwright/test';
import {
  API_MAIL_ENV,
  E2E_DATABASE_URL,
  E2E_REDIS_URL,
  MAIL_SINK_SERVER,
} from '../api/test/e2e/support/environment';

const API_PORT = Number(process.env.E2E_API_PORT ?? 3110);
const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 3120);
const isCI = Boolean(process.env.CI);

// Sobe a API buildada e o Next em modo produção, em portas próprias, e dirige um navegador de
// verdade: é o único lugar em que login, cookies da sessão e telas são testados juntos.
export default defineConfig({
  testDir: './test/e2e',
  testMatch: '**/*.e2e.ts',
  globalSetup: './test/e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node dist/main.js',
      cwd: '../api',
      url: `http://127.0.0.1:${API_PORT}/health/live`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        NODE_ENV: 'test',
        PORT: String(API_PORT),
        LOG_LEVEL: 'silent',
        RATE_LIMIT_MAX: '1000',
        AUTH_RATE_LIMIT_MAX: '1000',
        TRUST_PROXY: 'loopback',
        RESERVATION_MAINTENANCE_INTERVAL_MS: '1000',
        DATABASE_URL: E2E_DATABASE_URL,
        REDIS_URL: E2E_REDIS_URL,
        // Os links dos emails abrem o Next que o teste dirige.
        APP_URL: `http://127.0.0.1:${WEB_PORT}`,
        ...API_MAIL_ENV,
      },
    },
    {
      command: `npx next start --port ${WEB_PORT}`,
      url: `http://127.0.0.1:${WEB_PORT}/login`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        API_URL: `http://127.0.0.1:${API_PORT}`,
        COOKIE_SECURE: 'false',
      },
    },
    MAIL_SINK_SERVER,
  ],
});

export const E2E_API_URL = `http://127.0.0.1:${API_PORT}/api/v1`;
