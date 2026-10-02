import type { ConfigService } from '@nestjs/config';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { EnvironmentVariables } from '../../src/core/config/env.validation';
import { PrismaTransactionRunner } from '../../src/core/database/prisma-transaction-runner';
import { PrismaService } from '../../src/core/database/prisma.service';
import {
  Invitation,
  InvitationChannel,
  InvitationStatus,
} from '../../src/modules/identity/domain/entities/invitation';
import { Person } from '../../src/modules/identity/domain/entities/person';
import { User } from '../../src/modules/identity/domain/entities/user';
import { PrismaInvitationRepository } from '../../src/modules/identity/infrastructure/prisma/prisma-invitation.repository';
import { PrismaPersonRepository } from '../../src/modules/identity/infrastructure/prisma/prisma-person.repository';
import { PrismaUserRepository } from '../../src/modules/identity/infrastructure/prisma/prisma-user.repository';
import { Email } from '../../src/shared/domain/value-objects/email';
import { TEST_DATABASE_URL, truncateAllTables } from './support/database';

const config = {
  get: () => TEST_DATABASE_URL,
} as unknown as ConfigService<EnvironmentVariables, true>;

const prisma = new PrismaService(config);
const invitations = new PrismaInvitationRepository(prisma);
const people = new PrismaPersonRepository(prisma);
const users = new PrismaUserRepository(prisma);
const transaction = new PrismaTransactionRunner(prisma);

const NOW = new Date('2026-09-29T12:00:00Z');
const EXPIRES_AT = new Date('2026-10-02T12:00:00Z');

interface Context {
  tenantId: string;
  condominiumId: string;
  personId: string;
}

async function seedTenant(label: string): Promise<Context> {
  const tenant = await prisma.tenant.create({ data: { name: `Tenant ${label}` } });
  const condominium = await prisma.condominium.create({
    data: {
      tenantId: tenant.id,
      name: `Residencial ${label}`,
      legalName: `Residencial ${label} LTDA`,
      document: `doc-${label}`,
      address: {},
    },
  });
  const person = await prisma.person.create({
    data: { tenantId: tenant.id, fullName: `Convidado ${label}` },
  });
  return { tenantId: tenant.id, condominiumId: condominium.id, personId: person.id };
}

function invitation(context: Context, tokenHash: string): Invitation {
  return Invitation.issue({
    tenantId: context.tenantId,
    condominiumId: context.condominiumId,
    personId: context.personId,
    channel: InvitationChannel.Email,
    destination: 'convidado@exemplo.com',
    tokenHash,
    context: 'onboarding',
    expiresAt: EXPIRES_AT,
    now: NOW,
  });
}

describe('convites no Postgres', () => {
  beforeEach(async () => {
    await truncateAllTables(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('persiste e recupera o convite pelo hash do token', async () => {
    const context = await seedTenant('a');
    const issued = invitation(context, 'hash-a');

    await invitations.save(issued);
    const found = await invitations.findByTokenHash('hash-a');

    expect(found?.id).toBe(issued.id);
    expect(found?.status).toBe(InvitationStatus.Pending);
    expect(found?.expiresAt).toEqual(EXPIRES_AT);
    expect(found?.destination).toBe('convidado@exemplo.com');
  });

  it('guarda a transição para aceito', async () => {
    const context = await seedTenant('b');
    const issued = invitation(context, 'hash-b');
    await invitations.save(issued);

    issued.accept(NOW);
    await invitations.save(issued);

    const found = await invitations.findByTokenHash('hash-b');
    expect(found?.status).toBe(InvitationStatus.Accepted);
    expect(found?.usedAt).toEqual(NOW);
  });

  it('lista apenas convites pendentes do condomínio', async () => {
    const first = await seedTenant('c');
    const second = await seedTenant('d');
    const pending = invitation(first, 'hash-pending');
    const accepted = invitation(first, 'hash-accepted');
    accepted.accept(NOW);
    const other = invitation(second, 'hash-other');
    await invitations.save(pending);
    await invitations.save(accepted);
    await invitations.save(other);

    const rows = await invitations.findPendingByCondominium(first.condominiumId);

    expect(rows.map((row) => row.id)).toEqual([pending.id]);
  });

  it('recusa dois convites com o mesmo hash de token', async () => {
    const context = await seedTenant('e');
    await invitations.save(invitation(context, 'hash-unico'));

    await expect(invitations.save(invitation(context, 'hash-unico'))).rejects.toThrow();
  });

  it('desfaz pessoa, acesso e convite quando a transação falha', async () => {
    const context = await seedTenant('f');
    const person = Person.create({ tenantId: context.tenantId, fullName: 'Convidado Novo' });
    const user = User.invite({
      tenantId: context.tenantId,
      personId: person.id,
      email: Email.create('novo@exemplo.com'),
    });

    await expect(
      transaction.run(async () => {
        await people.save(person);
        await users.save(user);
        await invitations.save(
          Invitation.issue({
            tenantId: context.tenantId,
            condominiumId: context.condominiumId,
            personId: person.id,
            channel: InvitationChannel.Email,
            destination: 'novo@exemplo.com',
            tokenHash: 'hash-rollback',
            context: 'onboarding',
            expiresAt: EXPIRES_AT,
            now: NOW,
          }),
        );
        throw new Error('falha depois das escritas');
      }),
    ).rejects.toThrow('falha depois das escritas');

    expect(await invitations.findByTokenHash('hash-rollback')).toBeNull();
    expect(await users.findByEmail('novo@exemplo.com')).toBeNull();
    expect(await people.findByIdForTenant(person.id, context.tenantId)).toBeNull();
  });

  it('confirma as escritas quando a transação termina', async () => {
    const context = await seedTenant('g');
    const person = Person.create({ tenantId: context.tenantId, fullName: 'Convidada Nova' });
    const user = User.invite({
      tenantId: context.tenantId,
      personId: person.id,
      email: Email.create('nova@exemplo.com'),
    });

    await transaction.run(async () => {
      await people.save(person);
      await users.save(user);
      await invitations.save(
        Invitation.issue({
          tenantId: context.tenantId,
          condominiumId: context.condominiumId,
          personId: person.id,
          channel: InvitationChannel.Email,
          destination: 'nova@exemplo.com',
          tokenHash: 'hash-commit',
          context: 'onboarding',
          expiresAt: EXPIRES_AT,
          now: NOW,
        }),
      );
    });

    expect(await invitations.findByTokenHash('hash-commit')).not.toBeNull();
    expect(await users.findByEmail('nova@exemplo.com')).not.toBeNull();
    expect(await users.findByPersonId(person.id)).not.toBeNull();
  });
});
