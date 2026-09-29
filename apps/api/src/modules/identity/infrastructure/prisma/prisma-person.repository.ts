import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/database/prisma.service';
import type { PersonRepository } from '../../application/ports/person.repository';
import type { Person } from '../../domain/entities/person';
import { toPerson } from '../persistence-mappers/identity.mappers';

@Injectable()
export class PrismaPersonRepository implements PersonRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByIdForTenant(id: string, tenantId: string): Promise<Person | null> {
    const row = await this.prisma.client().person.findFirst({ where: { id, tenantId } });
    return row ? toPerson(row) : null;
  }

  async findByCpfHashForTenant(cpfHash: string, tenantId: string): Promise<Person | null> {
    const row = await this.prisma.client().person.findFirst({ where: { cpfHash, tenantId } });
    return row ? toPerson(row) : null;
  }

  // O hash do CPF vem calculado de fora: o domínio não conhece o segredo (ADR-0004).
  async save(person: Person, cpfHash?: string): Promise<void> {
    const data = {
      fullName: person.fullName,
      birthDate: person.birthDate ?? null,
      phone: person.phone?.value ?? null,
      cpfLast4: person.cpfLast4 ?? null,
      ...(cpfHash === undefined ? {} : { cpfHash }),
    };

    await this.prisma.client().person.upsert({
      where: { id: person.id },
      create: { id: person.id, tenantId: person.tenantId, ...data },
      update: data,
    });
  }
}
