import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, isTransient, sessionRequest } from '@/lib/api/client';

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

  it('sem resposta do servidor vira erro de rede, com mensagem própria', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
    );

    await expect(api('me')).rejects.toMatchObject({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Sem conexão com o servidor. Confira sua internet e tente de novo.',
    });
    await expect(sessionRequest('/api/session', 'POST', {})).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
    });
  });

  it('API fora do ar tem mensagem própria', async () => {
    respond(503, { code: 'API_UNAVAILABLE', message: 'API unavailable' });

    await expect(api('me')).rejects.toMatchObject({
      message: 'Não foi possível falar com o servidor agora. Tente de novo em instantes.',
    });
  });

  it('validação aponta os campos que a tela conhece, e cai na mensagem geral se algum for novo', async () => {
    respond(400, {
      code: 'VALIDATION_ERROR',
      details: [
        { field: 'cpf', messages: ['cpf is invalid'] },
        { field: 'address.zipCode', messages: ['zipCode is invalid'] },
      ],
    });
    await expect(api('residents', { method: 'POST', body: {} })).rejects.toMatchObject({
      message: 'Confira os campos CPF e CEP.',
    });

    respond(400, { code: 'VALIDATION_ERROR', details: [{ field: 'plate', messages: ['x'] }] });
    await expect(api('units/u1/vehicles', { method: 'POST', body: {} })).rejects.toMatchObject({
      message: 'Confira o campo placa.',
    });

    respond(400, {
      code: 'VALIDATION_ERROR',
      details: [
        { field: 'cpf', messages: ['x'] },
        { field: 'campoNovo', messages: ['y'] },
      ],
    });
    await expect(api('residents', { method: 'POST', body: {} })).rejects.toMatchObject({
      message: 'Confira os dados informados.',
    });
  });
});

describe('isTransient', () => {
  it('só tenta de novo a falha sem resposta ou do servidor', () => {
    expect(isTransient(new ApiError(0, 'NETWORK_ERROR'))).toBe(true);
    expect(isTransient(new ApiError(503, 'API_UNAVAILABLE'))).toBe(true);
    expect(isTransient(new TypeError('falhou'))).toBe(true);
    expect(isTransient(new ApiError(404, 'NOT_FOUND'))).toBe(false);
    expect(isTransient(new ApiError(401, 'SESSION_INVALID'))).toBe(false);
  });
});
