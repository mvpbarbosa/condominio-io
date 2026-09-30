import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { RequestContext } from '../../../core/context/request-context';
import { PrismaService } from '../../../core/database/prisma.service';
import type { DomainEvent } from '../../../shared/domain/domain-event';
import type { CommunicationPublished } from '../../communication/domain/events/communication-published.event';
import type { InvitationAccepted } from '../../identity/domain/events/invitation-accepted.event';
import type { MembershipReactivated } from '../../identity/domain/events/membership-reactivated.event';
import type { MembershipRolesChanged } from '../../identity/domain/events/membership-roles-changed.event';
import type { MembershipSuspended } from '../../identity/domain/events/membership-suspended.event';
import type { RolePermissionsChanged } from '../../identity/domain/events/role-permissions-changed.event';
import type { PersonUnitLinked } from '../../people/domain/events/person-unit-linked.event';
import type { PersonUnitUnlinked } from '../../people/domain/events/person-unit-unlinked.event';
import type { RequestReviewed } from '../../people/domain/events/request-reviewed.event';
import { AUDIT_REPOSITORY, type AuditRepository } from '../application/audit';

interface ReservationEvent extends DomainEvent {
  reservationId: string;
  condominiumId: string;
  status: string;
}

interface Described {
  condominiumId?: string;
  // Só vale quando a requisição não tem usuário, como no aceite de convite pela rota pública.
  actorUserId?: string;
  resource: string;
  resourceId: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}

// Registra os eventos com consumidor Audit em docs/01. Ator e requisição saem do contexto da
// requisição que publicou o evento; ação vinda de job fica sem ator (ADR-0019). Falha de gravação
// é logada e não desfaz a ação, que já foi commitada.
@Injectable()
export class AuditEventsListener {
  private readonly logger = new Logger(AuditEventsListener.name);

  constructor(
    @Inject(AUDIT_REPOSITORY) private readonly audit: AuditRepository,
    private readonly prisma: PrismaService,
  ) {}

  @OnEvent('reservation.created')
  @OnEvent('reservation.approved')
  @OnEvent('reservation.rejected')
  @OnEvent('reservation.cancelled')
  @OnEvent('reservation.expired')
  onReservation(event: ReservationEvent): Promise<void> {
    return this.record(event, () => ({
      condominiumId: event.condominiumId,
      resource: 'reservation',
      resourceId: event.reservationId,
      after: { status: event.status },
    }));
  }

  @OnEvent('identity.invitation.accepted')
  onInvitationAccepted(event: InvitationAccepted): Promise<void> {
    return this.record(event, async () => ({
      condominiumId: event.condominiumId,
      actorUserId: await this.userOfPerson(event.personId),
      resource: 'invitation',
      resourceId: event.invitationId,
      after: { personId: event.personId },
    }));
  }

  @OnEvent('identity.role.permissions-changed')
  onPermissionsChanged(event: RolePermissionsChanged): Promise<void> {
    return this.record(event, () => ({
      condominiumId: event.condominiumId,
      resource: 'role',
      resourceId: event.roleId,
      before: { permissions: event.before },
      after: { permissions: event.after },
    }));
  }

  @OnEvent('identity.membership.roles-changed')
  onMembershipRolesChanged(event: MembershipRolesChanged): Promise<void> {
    return this.record(event, () => ({
      condominiumId: event.condominiumId,
      resource: 'membership',
      resourceId: event.membershipId,
      before: { roleIds: event.before },
      after: { roleIds: event.after },
    }));
  }

  @OnEvent('identity.membership.suspended')
  @OnEvent('identity.membership.reactivated')
  onMembershipStatusChanged(event: MembershipSuspended | MembershipReactivated): Promise<void> {
    return this.record(event, () => ({
      condominiumId: event.condominiumId,
      resource: 'membership',
      resourceId: event.membershipId,
      after: {
        userId: event.userId,
        status: event.name === 'identity.membership.suspended' ? 'SUSPENDED' : 'ACTIVE',
      },
    }));
  }

  @OnEvent('people.request.reviewed')
  onRequestReviewed(event: RequestReviewed): Promise<void> {
    return this.record(event, () => ({
      condominiumId: event.condominiumId,
      resource: 'request',
      resourceId: event.requestId,
      after: { status: event.status },
    }));
  }

  @OnEvent('people.person-unit.linked')
  onPersonUnitLinked(event: PersonUnitLinked): Promise<void> {
    return this.record(event, async () => ({
      condominiumId: await this.condominiumOfUnit(event.unitId),
      resource: 'person-unit',
      resourceId: event.personUnitId,
      after: { personId: event.personId, unitId: event.unitId, relationType: event.relationType },
    }));
  }

  @OnEvent('people.person-unit.unlinked')
  onPersonUnitUnlinked(event: PersonUnitUnlinked): Promise<void> {
    return this.record(event, async () => ({
      condominiumId: await this.condominiumOfUnit(event.unitId),
      resource: 'person-unit',
      resourceId: event.personUnitId,
      after: { personId: event.personId, unitId: event.unitId, ended: true },
    }));
  }

  @OnEvent('communication.published')
  onCommunicationPublished(event: CommunicationPublished): Promise<void> {
    return this.record(event, () => ({
      condominiumId: event.condominiumId,
      resource: 'communication',
      resourceId: event.communicationId,
    }));
  }

  private async record(
    event: DomainEvent,
    describe: () => Described | Promise<Described>,
  ): Promise<void> {
    try {
      const described = await describe();
      const context = RequestContext.current();
      const tenantId = await this.tenantOf(described.condominiumId);
      if (!tenantId) {
        this.logger.warn({ action: event.name }, 'Audit entry skipped without tenant');
        return;
      }
      await this.audit.append({
        tenantId,
        condominiumId: described.condominiumId,
        actorUserId: context?.userId ?? described.actorUserId,
        action: event.name,
        resource: described.resource,
        resourceId: described.resourceId,
        before: described.before,
        after: described.after,
        requestId: context?.requestId ?? `system:${randomUUID()}`,
        createdAt: event.occurredAt,
      });
    } catch (error) {
      this.logger.error({ err: error, action: event.name }, 'Could not write audit log');
    }
  }

  private async tenantOf(condominiumId: string | undefined): Promise<string | undefined> {
    if (!condominiumId) return RequestContext.current()?.tenantId;
    const condominium = await this.prisma.client().condominium.findUnique({
      where: { id: condominiumId },
      select: { tenantId: true },
    });
    return condominium?.tenantId;
  }

  private async condominiumOfUnit(unitId: string): Promise<string | undefined> {
    const unit = await this.prisma.client().unit.findUnique({
      where: { id: unitId },
      select: { condominiumId: true },
    });
    return unit?.condominiumId;
  }

  private async userOfPerson(personId: string): Promise<string | undefined> {
    const user = await this.prisma.client().user.findUnique({
      where: { personId },
      select: { id: true },
    });
    return user?.id;
  }
}
