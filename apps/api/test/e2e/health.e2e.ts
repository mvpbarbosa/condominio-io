import { expect, test } from '@playwright/test';

test.describe('Health', () => {
  test('GET /health/live responde 200 fora do prefixo versionado', async ({ request }) => {
    const response = await request.get('/health/live');

    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  test('rotas de produto ficam sob /api/v1', async ({ request }) => {
    const response = await request.get('/api/v1/health/live');

    expect(response.status()).toBe(404);
  });
});
