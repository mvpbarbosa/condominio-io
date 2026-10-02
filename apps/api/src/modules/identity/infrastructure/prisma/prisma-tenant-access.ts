import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/database/prisma.service';
import type { TenantAccess } from '../../application/ports/tenant-access';

@Injectable()
export class PrismaTenantAccess implements TenantAccess {
  constructor(private readonly prisma: PrismaService) {}

  async isActive(tenantId: string): Promise<boolean> {
    const tenant = await this.prisma.client().tenant.findFirst({
      where: { id: tenantId, status: 'ACTIVE' },
      select: { id: true },
    });
    return tenant !== null;
  }

  async tenantOfCondominium(condominiumId: string): Promise<string | null> {
    const condominium = await this.prisma.client().condominium.findUnique({
      where: { id: condominiumId },
      select: { tenantId: true },
    });
    return condominium?.tenantId ?? null;
  }
}
