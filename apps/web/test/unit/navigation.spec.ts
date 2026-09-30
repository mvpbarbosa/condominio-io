import { describe, expect, it } from 'vitest';
import { safeNext } from '@/lib/navigation';

describe('safeNext', () => {
  it('aceita caminho interno', () => {
    expect(safeNext('/reservas?status=PENDING')).toBe('/reservas?status=PENDING');
  });

  it.each(['https://outro.site', '//outro.site/login', '/\\outro.site', 'painel', ''])(
    'recusa %j e volta ao painel, para não virar redirecionamento aberto',
    (value) => {
      expect(safeNext(value)).toBe('/painel');
    },
  );

  it('usa o primeiro valor quando a URL repete o parâmetro', () => {
    expect(safeNext(['/comunicados', '/outro'])).toBe('/comunicados');
    expect(safeNext(undefined)).toBe('/painel');
  });
});
