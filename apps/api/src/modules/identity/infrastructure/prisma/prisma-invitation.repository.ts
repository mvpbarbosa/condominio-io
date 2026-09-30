import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/database/prisma.service';
import type { InvitationRepository } from '../../application/ports/invitation.repository';
import type { Invitation } from '../../domain/entities/invitation';
import { InvitationStatus } from '../../domain/entities/invitation';
import { toInvitation } from '../persistence-mappers/identity.mappers';

@Injectable()
export class PrismaInvitationRepository implements InvitationRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByTokenHash(tokenHash: string): Promise<Invitation | null> {
    const row = await this.prisma.client().invitation.findUnique({ where: { tokenHash } });
    return row ? toInvitation(row) : null;
  }

  async findPendingByCondominium(condominiumId: string): Promise<Invitation[]> {
    const rows = await this.prisma.client().invitation.findMany({
      where: { condominiumId, status: InvitationStatus.Pending },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toInvitation);
  }

  async save(invitation: Invitation): Promise<void> {
    const status = invitation.status;
    await this.prisma.client().invitation.upsert({
      where: { id: invitation.id },
      create: {
        id: invitation.id,
        tenantId: invitation.tenantId,
        condominiumId: invitation.condominiumId,
        personId: invitation.personId,
        channel: invitation.channel,
        destination: invitation.destination,
        tokenHash: invitation.tokenHash,
        status,
        context: invitation.context,
        roleId: invitation.roleId ?? null,
        expiresAt: invitation.expiresAt,
        createdAt: invitation.createdAt,
        usedAt: invitation.usedAt ?? null,
      },
      update: { status, usedAt: invitation.usedAt ?? null },
    });
  }
}
