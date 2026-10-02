import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/database/prisma.service';
import type { Prisma } from '../../../../generated/prisma/client';
import type { CondominiumRepository } from '../../application/ports/condominium.repository';
import type { Condominium } from '../../domain/entities/condominium';
import { toCondominium } from '../persistence-mappers/condominium.mappers';

@Injectable()
export class PrismaCondominiumRepository implements CondominiumRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByIdForTenant(id: string, tenantId: string): Promise<Condominium | null> {
    const row = await this.prisma.client().condominium.findFirst({ where: { id, tenantId } });
    return row ? toCondominium(row) : null;
  }

  async existsWithDocument(tenantId: string, document: string): Promise<boolean> {
    const found = await this.prisma.client().condominium.findFirst({
      where: { tenantId, document },
      select: { id: true },
    });
    return found !== null;
  }

  async save(condominium: Condominium): Promise<void> {
    const status = condominium.status;
    const { complement, ...address } = condominium.address.toJSON();
    const data = {
      name: condominium.name,
      legalName: condominium.legalName,
      document: condominium.document.digits,
      phone: condominium.phone?.value ?? null,
      email: condominium.email?.value ?? null,
      // jsonb não aceita undefined: complemento ausente simplesmente não vai para a coluna.
      address: { ...address, ...(complement ? { complement } : {}) },
      settings: condominium.settings as Prisma.InputJsonObject,
      timezone: condominium.timezone.name,
      status,
    };

    await this.prisma.client().condominium.upsert({
      where: { id: condominium.id },
      create: { id: condominium.id, tenantId: condominium.tenantId, ...data },
      update: data,
    });
  }
}
