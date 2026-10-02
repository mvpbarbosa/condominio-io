import { describe, expect, it } from 'vitest';
import { MembershipReactivated } from '../events/membership-reactivated.event';
import { MembershipRolesChanged } from '../events/membership-roles-changed.event';
import { MembershipSuspended } from '../events/membership-suspended.event';
import { CondominiumMembership, MembershipStatus } from './condominium-membership';

const input = { userId: 'user-1', condominiumId: 'cond-1' };
const NOW = new Date('2026-09-30T12:00:00Z');

describe('CondominiumMembership', () => {
  it('nasce ativa e sem papéis duplicados', () => {
    const membership = CondominiumMembership.create({ ...input, roleIds: ['role-1', 'role-1'] });

    expect(membership.status).toBe(MembershipStatus.Active);
    expect(membership.isActive).toBe(true);
    expect(membership.roleIds).toEqual(['role-1']);
  });

  it('atribui papel sem duplicar', () => {
    const membership = CondominiumMembership.create(input);
    membership.assignRole('role-1');
    membership.assignRole('role-1');

    expect(membership.roleIds).toEqual(['role-1']);
    expect(membership.hasRole('role-1')).toBe(true);
  });

  it('remove papel', () => {
    const membership = CondominiumMembership.create({ ...input, roleIds: ['role-1', 'role-2'] });
    membership.removeRole('role-1');

    expect(membership.roleIds).toEqual(['role-2']);
    expect(membership.hasRole('role-1')).toBe(false);
  });

  describe('troca de papéis', () => {
    it('substitui a lista e registra o antes e o depois', () => {
      const membership = CondominiumMembership.create({ ...input, roleIds: ['role-b'] });

      membership.replaceRoles(['role-c', 'role-a', 'role-a'], NOW);

      expect(membership.roleIds).toEqual(['role-a', 'role-c']);
      expect(membership.pullDomainEvents()).toEqual([
        new MembershipRolesChanged(
          membership.id,
          'cond-1',
          'user-1',
          ['role-b'],
          ['role-a', 'role-c'],
          NOW,
        ),
      ]);
    });

    it('mesma lista em outra ordem não gera evento', () => {
      const membership = CondominiumMembership.create({ ...input, roleIds: ['role-a', 'role-b'] });

      membership.replaceRoles(['role-b', 'role-a'], NOW);

      expect(membership.pullDomainEvents()).toEqual([]);
    });

    it('recusa ficar sem papel: tirar o acesso é suspender', () => {
      const membership = CondominiumMembership.create({ ...input, roleIds: ['role-a'] });

      expect(() => membership.replaceRoles([], NOW)).toThrow(
        expect.objectContaining({ code: 'VALIDATION_ERROR', field: 'roleIds' }),
      );
      expect(membership.roleIds).toEqual(['role-a']);
    });
  });

  describe('suspensão', () => {
    it('suspende e reativa registrando cada mudança', () => {
      const membership = CondominiumMembership.create(input);

      membership.suspend(NOW);
      expect(membership.isActive).toBe(false);
      membership.reactivate(NOW);
      expect(membership.isActive).toBe(true);

      expect(membership.pullDomainEvents()).toEqual([
        new MembershipSuspended(membership.id, 'cond-1', 'user-1', NOW),
        new MembershipReactivated(membership.id, 'cond-1', 'user-1', NOW),
      ]);
    });

    it('repetir o estado atual não gera evento', () => {
      const membership = CondominiumMembership.create(input);

      membership.reactivate(NOW);
      membership.suspend(NOW);
      membership.suspend(NOW);

      expect(membership.pullDomainEvents()).toHaveLength(1);
    });
  });
});
