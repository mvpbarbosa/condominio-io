import { describe, expect, it } from 'vitest';
import { CONDOMINIUM_PERMISSION_KEYS } from '../../../api/src/modules/identity/domain/permissions';
import { auditActionLabel, invitationLink, PERMISSION_GROUPS, roleLabel } from '@/lib/admin-labels';

describe('rótulos da administração', () => {
  it('a tela de papéis oferece exatamente as permissões de condomínio do catálogo da API', () => {
    const offered = PERMISSION_GROUPS.flatMap((group) => group.permissions.map(([key]) => key));

    expect([...offered].sort()).toEqual([...CONDOMINIUM_PERMISSION_KEYS].sort());
  });

  it('traduz os papéis padrão e mantém o nome dos criados no condomínio', () => {
    expect(roleLabel('sindico')).toBe('Síndico');
    expect(roleLabel('zelador')).toBe('zelador');
  });

  it('mostra o nome do evento quando a ação não tem tradução', () => {
    expect(auditActionLabel('identity.membership.suspended')).toBe('Membro suspenso');
    expect(auditActionLabel('evento.novo')).toBe('evento.novo');
  });

  it('monta o link do convite na origem da tela', () => {
    expect(invitationLink('https://app.condominio.io', 'abc_123')).toBe(
      'https://app.condominio.io/convite/abc_123',
    );
  });
});
