import { Logger } from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RequestContext } from '../../../core/context/request-context';
import type { PrismaService } from '../../../core/database/prisma.service';
import { InvitationAccepted } from '../../identity/domain/events/invitation-accepted.event';
import { MembershipRolesChanged } from '../../identity/domain/events/membership-roles-changed.event';
import { MembershipSuspended } from '../../identity/domain/events/membership-suspended.event';
import { PasswordChanged } from '../../identity/domain/events/password-changed.event';
import { RolePermissionsChanged } from '../../identity/domain/events/role-permissions-changed.event';
import { PersonUnitLinked } from '../../people/domain/events/person-unit-linked.event';
import type { AuditEntry, AuditRepository } from '../application/audit';
import { AuditEventsListener } from './audit-events.listener';

const NOW = new Date('2026-09-29T12:00:00Z');

const approved = {
  name: 'reservation.approved',
  reservationId: 'reserva-1',
  condominiumId: 'condominio-1',
  status: 'CONFIRMED',
  occurredAt: NOW,
};

function setup(append: (entry: AuditEntry) => Promise<void> = () => Promise.resolve()) {
  const entries: AuditEntry[] = [];
  const audit: AuditRepository = {
    append: (entry) => {
      entries.push(entry);
      return append(entry);
    },
    findPage: () => Promise.reject(new Error('não usado')),
  };
  const client = {
    condominium: {
      findUnique: ({ where }: { where: { id: string } }) =>
        Promise.resolve(where.id === 'condominio-1' ? { tenantId: 'tenant-1' } : null),
    },
    unit: { findUnique: () => Promise.resolve({ condominiumId: 'condominio-1' }) },
    user: { findUnique: () => Promise.resolve({ id: 'convidado-1' }) },
  };
  const prisma = { client: () => client } as unknown as PrismaService;
  return { listener: new AuditEventsListener(audit, prisma), entries };
}

describe('AuditEventsListener', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('grava a ação com o ator e o requestId da requisição que publicou o evento', async () => {
    const { listener, entries } = setup();

    await RequestContext.run(
      { requestId: 'req-1', userId: 'sindico-1', tenantId: 'tenant-1' },
      () => listener.onReservation(approved),
    );

    expect(entries).toEqual([
      {
        tenantId: 'tenant-1',
        condominiumId: 'condominio-1',
        actorUserId: 'sindico-1',
        action: 'reservation.approved',
        resource: 'reservation',
        resourceId: 'reserva-1',
        after: { status: 'CONFIRMED' },
        requestId: 'req-1',
        createdAt: NOW,
      },
    ]);
  });

  it('ação de job fica sem ator e com o id do job', async () => {
    const { listener, entries } = setup();

    await RequestContext.run({ requestId: 'job:expire-pending:7' }, () =>
      listener.onReservation({ ...approved, name: 'reservation.expired', status: 'EXPIRED' }),
    );

    expect(entries[0]).toMatchObject({
      action: 'reservation.expired',
      requestId: 'job:expire-pending:7',
    });
    expect(entries[0]?.actorUserId).toBeUndefined();
  });

  it('troca de senha fica no tenant do usuário, sem nada da senha na trilha', async () => {
    const { listener, entries } = setup();

    await RequestContext.run({ requestId: 'req-9', userId: 'user-9', tenantId: 'tenant-9' }, () =>
      listener.onPasswordChanged(new PasswordChanged('user-9', 'tenant-9', NOW)),
    );

    expect(entries).toEqual([
      {
        tenantId: 'tenant-9',
        actorUserId: 'user-9',
        action: 'identity.user.password-changed',
        resource: 'user',
        resourceId: 'user-9',
        requestId: 'req-9',
        createdAt: NOW,
      },
    ]);
  });

  it('fora de qualquer contexto, o requestId marca a origem como sistema', async () => {
    const { listener, entries } = setup();

    await listener.onReservation(approved);

    expect(entries[0]?.requestId).toMatch(/^system:/);
    expect(entries[0]?.actorUserId).toBeUndefined();
  });

  it('mudança de permissão guarda o antes e o depois', async () => {
    const { listener, entries } = setup();

    await RequestContext.run({ requestId: 'req-2', userId: 'sindico-1' }, () =>
      listener.onPermissionsChanged(
        new RolePermissionsChanged(
          'papel-1',
          'condominio-1',
          ['space.read'],
          ['reservation.read', 'space.read'],
          NOW,
        ),
      ),
    );

    expect(entries[0]).toMatchObject({
      action: 'identity.role.permissions-changed',
      resource: 'role',
      resourceId: 'papel-1',
      before: { permissions: ['space.read'] },
      after: { permissions: ['reservation.read', 'space.read'] },
    });
  });

  it('aceite de convite pela rota pública tem o próprio convidado como ator', async () => {
    const { listener, entries } = setup();

    await RequestContext.run({ requestId: 'req-3' }, () =>
      listener.onInvitationAccepted(
        new InvitationAccepted('convite-1', 'condominio-1', 'pessoa-1', NOW),
      ),
    );

    expect(entries[0]).toMatchObject({
      action: 'identity.invitation.accepted',
      actorUserId: 'convidado-1',
      requestId: 'req-3',
    });
  });

  it('vínculo com unidade acha o condomínio pela unidade', async () => {
    const { listener, entries } = setup();

    await RequestContext.run({ requestId: 'req-4', userId: 'sindico-1' }, () =>
      listener.onPersonUnitLinked(
        new PersonUnitLinked('vinculo-1', 'pessoa-1', 'unidade-1', 'OWNER', NOW),
      ),
    );

    expect(entries[0]).toMatchObject({
      tenantId: 'tenant-1',
      condominiumId: 'condominio-1',
      resource: 'person-unit',
      after: { personId: 'pessoa-1', unitId: 'unidade-1', relationType: 'OWNER' },
    });
  });

  it('troca de papéis e suspensão de membro guardam o que mudou', async () => {
    const { listener, entries } = setup();

    await RequestContext.run({ requestId: 'req-5', userId: 'sindico-1' }, async () => {
      await listener.onMembershipRolesChanged(
        new MembershipRolesChanged(
          'vinculo-1',
          'condominio-1',
          'morador-1',
          ['r-morador'],
          ['r-admin'],
          NOW,
        ),
      );
      await listener.onMembershipStatusChanged(
        new MembershipSuspended('vinculo-1', 'condominio-1', 'morador-1', NOW),
      );
    });

    expect(entries).toMatchObject([
      {
        action: 'identity.membership.roles-changed',
        resource: 'membership',
        resourceId: 'vinculo-1',
        actorUserId: 'sindico-1',
        before: { roleIds: ['r-morador'] },
        after: { roleIds: ['r-admin'] },
      },
      {
        action: 'identity.membership.suspended',
        after: { userId: 'morador-1', status: 'SUSPENDED' },
      },
    ]);
  });

  it('sem tenant conhecido não grava', async () => {
    const { listener, entries } = setup();
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    await listener.onReservation({ ...approved, condominiumId: 'sumiu' });

    expect(entries).toEqual([]);
  });

  it('falha ao gravar é logada e não desfaz a ação já commitada', async () => {
    const { listener } = setup(() => Promise.reject(new Error('banco fora')));
    const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    await expect(listener.onReservation(approved)).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledOnce();
  });
});
