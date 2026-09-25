import { describe, expect, it } from 'vitest';
import { CondominiumMembership, MembershipStatus } from './condominium-membership';

const input = { userId: 'user-1', condominiumId: 'cond-1' };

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

  it('suspende e reativa o vínculo', () => {
    const membership = CondominiumMembership.create(input);
    membership.suspend();

    expect(membership.isActive).toBe(false);

    membership.reactivate();

    expect(membership.isActive).toBe(true);
  });
});
