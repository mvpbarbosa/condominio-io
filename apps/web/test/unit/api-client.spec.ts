import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError } from '@/lib/api/client';

function respond(status: number, body?: unknown) {
  const fetchMock = vi.fn(() =>
    Promise.resolve(
      new Response(body === undefined ? null : JSON.stringify(body), {
        status,
        headers: { 'content-type': 'application/json' },
      }),
    ),
  );
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('api', () => {
  it('chama o proxy do Next com a query e o condomínio do contexto', async () => {
    const fetchMock = respond(200, { data: [] });

    await api('reservations', {
      condominiumId: 'cond-1',
      query: { status: 'PENDING', limit: 5, unitId: undefined },
    });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/proxy/reservations?status=PENDING&limit=5',
      expect.objectContaining({
        method: 'GET',
        headers: { 'x-condominium-id': 'cond-1' },
        credentials: 'same-origin',
      }),
    );
  });

  it('envia o corpo como JSON', async () => {
    const fetchMock = respond(201, { id: 'r1' });

    await api('reservations', { method: 'POST', body: { spaceId: 's1' } });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/proxy/reservations',
      expect.objectContaining({
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ spaceId: 's1' }),
      }),
    );
  });

  it('traduz o code da API para a mensagem da tela', async () => {
    respond(409, { code: 'RESERVATION_CONFLICT', message: 'Reservation conflict' });

    const failure = await api('reservations', { method: 'POST', body: {} }).catch(
      (error: unknown) => error,
    );

    expect(failure).toBeInstanceOf(ApiError);
    expect(failure).toMatchObject({
      status: 409,
      code: 'RESERVATION_CONFLICT',
      message: 'Este horário acabou de ser reservado. Escolha outro.',
    });
  });

  it('code desconhecido cai na mensagem genérica, e 204 volta sem corpo', async () => {
    respond(500, { code: 'INTERNAL_ERROR' });
    await expect(api('me')).rejects.toMatchObject({
      message: 'Não foi possível concluir. Tente de novo em instantes.',
    });

    respond(204);
    await expect(api('notifications/n1/read', { method: 'POST' })).resolves.toBeUndefined();
  });
});
