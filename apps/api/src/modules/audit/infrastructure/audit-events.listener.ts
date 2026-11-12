import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { RequestContext } from '../../../core/context/request-context';
import { PrismaService } from '../../../core/database/prisma.service';
import type { DomainEvent } from '../../../shared/domain/domain-event';
import type { CommunicationPublished } from '../../communication/domain/events/communication-published.event';
import type { UnitDeleted } from '../../condominium/domain/events/unit-deleted.event';
import type { InvitationAccepted } from '../../identity/domain/events/invitation-accepted.event';
import type { MemberPasswordResetSent } from '../../identity/domain/events/member-password-reset-sent.event';
import type { MembershipReactivated } from '../../identity/domain/events/membership-reactivated.event';
import type { MembershipRolesChanged } from '../../identity/domain/events/membership-roles-changed.event';
import type { MembershipSuspended } from '../../identity/domain/events/membership-suspended.event';
import type { PasswordChanged } from '../../identity/domain/events/password-changed.event';
import type { RolePermissionsChanged } from '../../identity/domain/events/role-permissions-changed.event';
import type { PersonUnitLinked } from '../../people/domain/events/person-unit-linked.event';
import type { PersonUnitUnlinked } from '../../people/domain/events/person-unit-unlinked.event';
import type { RequestReviewed } from '../../people/domain/events/request-reviewed.event';
import type { ParkingSpaceChanged, VehicleChanged } from '../../parking/domain/parking.events';
import type { PlanChanged } from '../../platform/domain/events/plan-changed.event';
import type { SubscriptionChanged } from '../../platform/domain/events/subscription-changed.event';
import type { TenantCreated } from '../../platform/domain/events/tenant-created.event';
import type { TenantUpdated } from '../../platform/domain/events/tenant-updated.event';
import { AUDIT_REPOSITORY, type AuditRepository } from '../application/audit';

interface ReservationEvent extends DomainEvent {
  reservationId: string;
  condominiumId: string;
  status: string;
}

interface Described {
  condominiumId?: string;
  // Ação da plataforma sobre um tenant: a entrada vai para o tenant afetado, não para o do ator.
  tenantId?: string;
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

  // A senha é do usuário, não de um condomínio: a entrada fica no tenant dele, sem antes nem
  // depois, porque nada da senha vai para a trilha.
  @OnEvent('identity.membership.password-reset-sent')
  onMemberPasswordResetSent(event: MemberPasswordResetSent): Promise<void> {
    return this.record(event, () => ({
      condominiumId: event.condominiumId,
      resource: 'membership',
      resourceId: event.membershipId,
      after: { userId: event.userId },
    }));
  }

  @OnEvent('identity.user.password-changed')
  onPasswordChanged(event: PasswordChanged): Promise<void> {
    return this.record(event, () => ({
      tenantId: event.tenantId,
      resource: 'user',
      resourceId: event.userId,
    }));
  }

  @OnEvent('platform.tenant.created')
  onTenantCreated(event: TenantCreated): Promise<void> {
    return this.record(event, () => ({
      tenantId: event.tenantId,
      resource: 'tenant',
      resourceId: event.tenantId,
      after: { name: event.tenantName, status: 'ACTIVE' },
    }));
  }

  @OnEvent('platform.tenant.updated')
  onTenantUpdated(event: TenantUpdated): Promise<void> {
    return this.record(event, () => ({
      tenantId: event.tenantId,
      resource: 'tenant',
      resourceId: event.tenantId,
      before: { ...event.before },
      after: { ...event.after },
    }));
  }

  // Plano não é de tenant nenhum: a entrada fica no tenant de quem agiu, o da plataforma.
  @OnEvent('platform.plan.created')
  @OnEvent('platform.plan.updated')
  onPlanChanged(event: PlanChanged): Promise<void> {
    return this.record(event, () => ({
      resource: 'plan',
      resourceId: event.planId,
      before: event.before ? { ...event.before } : undefined,
      after: { ...event.after },
    }));
  }

  @OnEvent('platform.subscription.started')
  @OnEvent('platform.subscription.updated')
  onSubscriptionChanged(event: SubscriptionChanged): Promise<void> {
    return this.record(event, () => ({
      tenantId: event.tenantId,
      resource: 'subscription',
      resourceId: event.subscriptionId,
      before: event.before ? { ...event.before } : undefined,
      after: { ...event.after },
    }));
  }

  @OnEvent('condominium.unit.deleted')
  onUnitDeleted(event: UnitDeleted): Promise<void> {
    return this.record(event, () => ({
      condominiumId: event.condominiumId,
      resource: 'unit',
      resourceId: event.unitId,
      before: { identifier: event.identifier, blockId: event.blockId ?? null },
    }));
  }

  @OnEvent('parking.space.created')
  @OnEvent('parking.space.assigned')
  onParkingSpaceChanged(event: ParkingSpaceChanged): Promise<void> {
    return this.record(event, () => ({
      condominiumId: event.condominiumId,
      resource: 'parking-space',
      resourceId: event.parkingSpaceId,
      before: event.before ? { ...event.before } : undefined,
      after: { ...event.after },
    }));
  }

  @OnEvent('parking.vehicle.registered')
  @OnEvent('parking.vehicle.removed')
  onVehicleChanged(event: VehicleChanged): Promise<void> {
    return this.record(event, async () => ({
      condominiumId: await this.condominiumOfUnit(event.unitId),
      resource: 'vehicle',
      resourceId: event.vehicleId,
      after: { unitId: event.unitId, plate: event.plate },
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
      const tenantId = described.tenantId ?? (await this.tenantOf(described.condominiumId));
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
