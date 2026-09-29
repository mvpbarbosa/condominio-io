import { describe, expect, it } from 'vitest';
import { DEFAULT_LIMIT, DEFAULT_PAGE, pageOffset, parseSort, toPage } from './page';

describe('paginação', () => {
  it('calcula o offset a partir da página', () => {
    expect(pageOffset({ page: DEFAULT_PAGE, limit: DEFAULT_LIMIT })).toBe(0);
    expect(pageOffset({ page: 3, limit: 20 })).toBe(40);
  });

  it('monta o envelope com os metadados da página', () => {
    expect(toPage(['a', 'b'], 42, { page: 2, limit: 20 })).toEqual({
      data: ['a', 'b'],
      meta: { page: 2, limit: 20, total: 42 },
    });
  });

  it('aceita campo permitido com direção', () => {
    expect(parseSort('identifier:desc', ['identifier'])).toEqual({
      field: 'identifier',
      direction: 'desc',
    });
  });

  it('assume asc quando a direção não vem', () => {
    expect(parseSort('identifier', ['identifier'])).toEqual({
      field: 'identifier',
      direction: 'asc',
    });
  });

  it('devolve undefined sem sort', () => {
    expect(parseSort(undefined, ['identifier'])).toBeUndefined();
  });

  it('recusa campo fora da lista e direção inválida', () => {
    expect(() => parseSort('passwordHash:asc', ['identifier'])).toThrow();
    expect(() => parseSort('identifier:cima', ['identifier'])).toThrow();
  });
});
