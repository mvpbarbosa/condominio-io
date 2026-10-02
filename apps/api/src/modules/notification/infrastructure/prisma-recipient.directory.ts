import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../core/database/prisma.service';
import type { Prisma } from '../../../generated/prisma/client';
import { PERMISSIONS } from '../../identity/domain/permissions';
import type { NotificationSource, RecipientDirectory, Recipients } from '../application/ports';
import { NotificationType } from '../domain/notification';

const REQUESTER_OF_RESERVATION = [
  NotificationType.ReservationApproved,
  NotificationType.ReservationRejected,
  NotificationType.ReservationCancelled,
  NotificationType.ReservationExpired,
];

// Modelo de leitura sobre as tabelas de outros contextos (padrão do ADR-0013). Todo destinatário
// precisa ter membership ativa no condomínio: quem saiu do condomínio não recebe mais nada dele.
@Injectable()
export class PrismaRecipientDirectory implements RecipientDirectory {
  constructor(private readonly prisma: PrismaService) {}

  async recipientsFor(source: NotificationSource): Promise<Recipients | null> {
    const condominium = await this.prisma.client().condominium.findUnique({
      where: { id: source.condominiumId },
      select: { tenantId: true },
    });
    if (!condominium) return null;

    const candidates = await this.candidatesFor(source);
    return {
      tenantId: condominium.tenantId,
      userIds: await this.activeMembers(source.condominiumId, candidates),
    };
  }

  private async candidatesFor(source: NotificationSource): Promise<string[]> {
    if (source.type === NotificationType.CommunicationPublished) {
      return this.communicationAudience(source);
    }
    if (source.type === NotificationType.ReservationPending) {
      return this.withPermission(source.condominiumId, PERMISSIONS.reservationApprove);
    }
    if (source.type === NotificationType.RequestCreated) {
      return this.withPermission(source.condominiumId, PERMISSIONS.requestReview);
    }
    if (REQUESTER_OF_RESERVATION.includes(source.type)) {
      const reservation = await this.prisma.client().reservation.findFirst({
        where: { id: source.resourceId, condominiumId: source.condominiumId },
        select: { requestedByUserId: true },
      });
      return reservation ? [reservation.requestedByUserId] : [];
    }
    if (source.type === NotificationType.RequestReviewed) {
      const request = await this.prisma.client().request.findFirst({
        where: { id: source.resourceId, condominiumId: source.condominiumId },
        select: { requestedByUserId: true },
      });
      return request ? [request.requestedByUserId] : [];
    }
    return [];
  }

  // Quem escreveu o comunicado não é notificado do próprio comunicado.
  private async communicationAudience(source: NotificationSource): Promise<string[]> {
    const communication = await this.prisma.client().communication.findFirst({
      where: { id: source.resourceId, condominiumId: source.condominiumId },
      select: { createdBy: true, audiences: { select: { scope: true, targetId: true } } },
    });
    if (!communication) return [];

    const targets = (scope: string) =>
      communication.audiences
        .filter((audience) => audience.scope === scope && audience.targetId)
        .map((audience) => audience.targetId as string);

    let userIds: string[];
    if (communication.audiences.some((audience) => audience.scope === 'CONDOMINIUM')) {
      userIds = await this.allMembers(source.condominiumId);
    } else {
      const units = targets('UNIT');
      const blocks = targets('BLOCK');
      const unitCondition: Prisma.PersonUnitWhereInput[] = [
        ...(units.length > 0 ? [{ unitId: { in: units } }] : []),
        ...(blocks.length > 0 ? [{ unit: { blockId: { in: blocks } } }] : []),
      ];
      const linked =
        unitCondition.length === 0
          ? []
          : await this.prisma.client().personUnit.findMany({
              where: {
                endDate: null,
                unit: { condominiumId: source.condominiumId },
                OR: unitCondition,
              },
              select: { person: { select: { user: { select: { id: true } } } } },
            });
      userIds = [
        ...targets('USERS'),
        ...linked
          .map((link) => link.person.user?.id)
          .filter((id): id is string => id !== undefined),
      ];
    }
    return userIds.filter((userId) => userId !== communication.createdBy);
  }

  private async withPermission(condominiumId: string, key: string): Promise<string[]> {
    const memberships = await this.prisma.client().condominiumMembership.findMany({
      where: {
        condominiumId,
        status: 'ACTIVE',
        roles: { some: { role: { permissions: { some: { permission: { key } } } } } },
      },
      select: { userId: true },
    });
    return memberships.map((membership) => membership.userId);
  }

  private async allMembers(condominiumId: string): Promise<string[]> {
    const memberships = await this.prisma.client().condominiumMembership.findMany({
      where: { condominiumId, status: 'ACTIVE' },
      select: { userId: true },
    });
    return memberships.map((membership) => membership.userId);
  }

  private async activeMembers(condominiumId: string, candidates: string[]): Promise<string[]> {
    const unique = [...new Set(candidates)];
    if (unique.length === 0) return [];
    const memberships = await this.prisma.client().condominiumMembership.findMany({
      where: { condominiumId, status: 'ACTIVE', userId: { in: unique } },
      select: { userId: true },
    });
    return memberships.map((membership) => membership.userId);
  }
}
