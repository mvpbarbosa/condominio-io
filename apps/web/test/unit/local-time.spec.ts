import { describe, expect, it } from 'vitest';
import { isoToLocal, localToIso } from '@/lib/local-time';

describe('hora local do condomínio', () => {
  it('converte a hora de parede do fuso do condomínio para UTC e de volta', () => {
    expect(localToIso('2026-10-10T08:00', 'America/Sao_Paulo')).toBe('2026-10-10T11:00:00.000Z');
    expect(localToIso('2026-10-10T08:00', 'America/Manaus')).toBe('2026-10-10T12:00:00.000Z');
    expect(isoToLocal('2026-10-10T11:00:00.000Z', 'America/Sao_Paulo')).toBe('2026-10-10T08:00');
  });

  it('atravessa a meia-noite do UTC sem trocar o dia local', () => {
    expect(localToIso('2026-10-10T22:30', 'America/Sao_Paulo')).toBe('2026-10-11T01:30:00.000Z');
    expect(isoToLocal('2026-10-11T01:30:00.000Z', 'America/Sao_Paulo')).toBe('2026-10-10T22:30');
  });

  it('acerta o deslocamento de fuso com horário de verão', () => {
    expect(localToIso('2026-07-01T09:00', 'Europe/Lisbon')).toBe('2026-07-01T08:00:00.000Z');
    expect(localToIso('2026-01-15T09:00', 'Europe/Lisbon')).toBe('2026-01-15T09:00:00.000Z');
  });
});
