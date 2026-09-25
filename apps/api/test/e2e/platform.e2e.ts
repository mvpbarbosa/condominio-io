import { expect, test } from '@playwright/test';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

test.describe('Plataforma HTTP', () => {
  test('propaga o x-request-id recebido quando válido', async ({ request }) => {
    const response = await request.get('/health/live', {
      headers: { 'x-request-id': 'req-e2e-123' },
    });

    expect(response.headers()['x-request-id']).toBe('req-e2e-123');
  });

  test('gera um x-request-id quando o recebido é inválido', async ({ request }) => {
    const response = await request.get('/health/live', {
      headers: { 'x-request-id': 'x'.repeat(100) },
    });

    expect(response.headers()['x-request-id']).toMatch(UUID);
  });

  test('responde rotas inexistentes com o envelope de erro padrão', async ({ request }) => {
    const response = await request.get('/api/v1/rota-inexistente', {
      headers: { 'x-request-id': 'req-404' },
    });

    expect(response.status()).toBe(404);
    expect(await response.json()).toEqual({
      code: 'NOT_FOUND',
      message: expect.any(String),
      requestId: 'req-404',
    });
  });

  test('aplica os headers de segurança', async ({ request }) => {
    const headers = (await request.get('/health/live')).headers();

    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-powered-by']).toBeUndefined();
  });

  test('publica o documento OpenAPI', async ({ request }) => {
    const response = await request.get('/api/docs-json');
    const document = (await response.json()) as { openapi: string; paths: object };

    expect(response.status()).toBe(200);
    expect(document.openapi).toMatch(/^3\./);
    expect(document.paths).toHaveProperty('/health/ready');
  });
});
