import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/database/prisma.service';
import type { AudienceDirectory } from '../../application/ports/audience-directory';
import type { AudienceReach } from '../../application/ports/communication.repository';
import { type Audience, AudienceScope } from '../../domain/entities/communication';

function targetsOf(audiences: readonly Audience[], scope: AudienceScope): string[] {
  return audiences
    .filter((audience) => audience.scope === scope && audience.targetId)
    .map((audience) => audience.targetId as string);
}

// Modelo de leitura sobre tabelas de outros contextos, como a ocupação de reservas (ADR-0013):
// resolver público é só consulta, nenhuma regra desses contextos é reimplementada aqui.
@Injectable()
export class PrismaAudienceDirectory implements AudienceDirectory {
  constructor(private readonly prisma: PrismaService) {}

  async targetsExist(condominiumId: string, audiences: readonly Audience[]): Promise<boolean> {
    const blocks = targetsOf(audiences, AudienceScope.Block);
    const units = targetsOf(audiences, AudienceScope.Unit);
    const users = targetsOf(audiences, AudienceScope.Users);
    const client = this.prisma.client();

    const [foundBlocks, foundUnits, foundUsers] = await Promise.all([
      blocks.length === 0
        ? 0
        : client.block.count({ where: { id: { in: blocks }, condominiumId } }),
      units.length === 0 ? 0 : client.unit.count({ where: { id: { in: units }, condominiumId } }),
      users.length === 0
        ? 0
        : client.condominiumMembership.count({
            where: { userId: { in: users }, condominiumId, status: 'ACTIVE' },
          }),
    ]);
    return (
      foundBlocks === blocks.length && foundUnits === units.length && foundUsers === users.length
    );
  }

  async reachOf(userId: string, condominiumId: string): Promise<AudienceReach> {
    const links = await this.prisma.client().personUnit.findMany({
      where: { endDate: null, person: { user: { id: userId } }, unit: { condominiumId } },
      select: { unitId: true, unit: { select: { blockId: true } } },
    });
    const blockIds = links
      .map((link) => link.unit.blockId)
      .filter((blockId): blockId is string => blockId !== null);
    return {
      userId,
      unitIds: [...new Set(links.map((link) => link.unitId))],
      blockIds: [...new Set(blockIds)],
    };
  }
}
