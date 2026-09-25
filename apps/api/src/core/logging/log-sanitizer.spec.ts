import { describe, expect, it } from 'vitest';
import { sanitizeUrl } from './log-sanitizer';

describe('sanitizeUrl', () => {
  it('mantém caminhos sem dados sensíveis', () => {
    expect(sanitizeUrl('/api/v1/condominiums/123/units')).toBe('/api/v1/condominiums/123/units');
  });

  it('descarta a query string', () => {
    expect(sanitizeUrl('/api/v1/spaces?token=abc&page=2')).toBe('/api/v1/spaces');
  });

  it('mascara o token do convite no caminho', () => {
    expect(sanitizeUrl('/api/v1/invitations/tok_9f8e7d/accept')).toBe(
      '/api/v1/invitations/[REDACTED]/accept',
    );
  });

  it('não altera a rota de criação de convites', () => {
    expect(sanitizeUrl('/api/v1/invitations')).toBe('/api/v1/invitations');
  });

  it('tolera url ausente', () => {
    expect(sanitizeUrl(undefined)).toBe('');
  });
});
