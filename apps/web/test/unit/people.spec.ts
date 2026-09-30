import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchAllUnits, unitLabel } from '@/lib/api/units';
import { formatDateOnly } from '@/lib/format';
import { describeChange, formatPhone, relationLabel } from '@/lib/people-labels';

function urlOf(input: RequestInfo | URL | undefined): string {
  if (input === undefined) return '';
  return typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
}

function json(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('fetchAllUnits', () => {
  it('segue as páginas até juntar todas as unidades', async () => {
    const units = (from: number, count: number) =>
      Array.from({ length: count }, (_, index) => ({
        id: `u${from + index}`,
        identifier: `${from + index}`,
        type: 'APARTMENT',
        status: 'ACTIVE',
      }));
    const fetchMock = vi.fn((input: RequestInfo | URL) => {
      const url = new URL(urlOf(input), 'http://localhost');
      const page = Number(url.searchParams.get('page'));
      return Promise.resolve(
        json({
          data: page === 1 ? units(1, 100) : units(101, 20),
          meta: { page, limit: 100, total: 120 },
        }),
      );
    });
    vi.stubGlobal('fetch', fetchMock);

    const all = await fetchAllUnits('cond-1');

    expect(all).toHaveLength(120);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(urlOf(fetchMock.mock.calls[0]?.[0])).toBe(
      '/api/proxy/condominiums/cond-1/units?page=1&limit=100&sort=identifier%3Aasc',
    );
  });

  it('para na primeira página quando ela já traz tudo', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(json({ data: [], meta: { page: 1, limit: 100, total: 0 } })),
    );
    vi.stubGlobal('fetch', fetchMock);

    expect(await fetchAllUnits('cond-1')).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('rótulos de pessoas e unidades', () => {
  it('mostra a unidade com o bloco quando há bloco', () => {
    const blocks = new Map([['b1', 'Bloco A']]);

    expect(unitLabel({ identifier: '101', blockId: 'b1' }, blocks)).toBe('Bloco A · 101');
    expect(unitLabel({ identifier: 'Casa 3' }, blocks)).toBe('Casa 3');
  });

  it('formata o telefone brasileiro e mantém outro formato como veio', () => {
    expect(formatPhone('+5511912345678')).toBe('(11) 91234-5678');
    expect(formatPhone('+551133334444')).toBe('(11) 3333-4444');
    expect(formatPhone('+14155550100')).toBe('+14155550100');
  });

  it('descreve só o que o pedido muda', () => {
    expect(describeChange({ phone: '+5511912345678' })).toEqual(['Telefone: (11) 91234-5678']);
    expect(describeChange({ fullName: 'Maria Souza', phone: '+5511912345678' })).toEqual([
      'Nome: Maria Souza',
      'Telefone: (11) 91234-5678',
    ]);
  });

  it('traduz a relação com a unidade', () => {
    expect(relationLabel('TENANT')).toBe('Inquilino');
    expect(relationLabel('OUTRA')).toBe('OUTRA');
  });

  it('mostra a data do vínculo sem passar por fuso', () => {
    expect(formatDateOnly('2026-09-01')).toBe('01/09/2026');
  });
});
