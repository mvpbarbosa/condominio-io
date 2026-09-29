import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/database/prisma.service';
import type { UserStatus } from '../../../../generated/prisma/enums';
import type { User } from '../../domain/entities/user';
import type { UserRepository } from '../../application/ports/user.repository';
import { toUser } from '../persistence-mappers/identity.mappers';

@Injectable()
export class PrismaUserRepository implements UserRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByIdForTenant(id: string, tenantId: string): Promise<User | null> {
    const row = await this.prisma.client().user.findFirst({ where: { id, tenantId } });
    return row ? toUser(row) : null;
  }

  async findByEmail(email: string): Promise<User | null> {
    const row = await this.prisma.client().user.findUnique({ where: { email } });
    return row ? toUser(row) : null;
  }

  async findByPersonId(personId: string): Promise<User | null> {
    const row = await this.prisma.client().user.findUnique({ where: { personId } });
    return row ? toUser(row) : null;
  }

  async findByIdForSession(id: string): Promise<User | null> {
    const row = await this.prisma.client().user.findUnique({ where: { id } });
    return row ? toUser(row) : null;
  }

  async save(user: User): Promise<void> {
    const status = user.status as UserStatus;
    await this.prisma.client().user.upsert({
      where: { id: user.id },
      create: {
        id: user.id,
        tenantId: user.tenantId,
        personId: user.personId,
        email: user.email.value,
        passwordHash: user.passwordHash ?? null,
        status,
        lastLoginAt: user.lastLoginAt ?? null,
      },
      update: {
        email: user.email.value,
        passwordHash: user.passwordHash ?? null,
        status,
        lastLoginAt: user.lastLoginAt ?? null,
      },
    });
  }
}
