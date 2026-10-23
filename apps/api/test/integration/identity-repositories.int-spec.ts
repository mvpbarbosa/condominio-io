import type { ConfigService } from '@nestjs/config';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { EnvironmentVariables } from '../../src/core/config/env.validation';
import { PrismaService } from '../../src/core/database/prisma.service';
import { CondominiumMembership } from '../../src/modules/identity/domain/entities/condominium-membership';
import { PasswordReset } from '../../src/modules/identity/domain/entities/password-reset';
import { RefreshToken } from '../../src/modules/identity/domain/entities/refresh-token';
import { PasswordResetInvalidError } from '../../src/modules/identity/domain/errors';
import { User, UserStatus } from '../../src/modules/identity/domain/entities/user';
import { PrismaMembershipRepository } from '../../src/modules/identity/infrastructure/prisma/prisma-membership.repository';
import { PrismaPasswordResetRepository } from '../../src/modules/identity/infrastructure/prisma/prisma-password-reset.repository';
import { PrismaPersonRepository } from '../../src/modules/identity/infrastructure/prisma/prisma-person.repository';
import { PrismaRefreshTokenRepository } from '../../src/modules/identity/infrastructure/prisma/prisma-refresh-token.repository';
import { PrismaUserRepository } from '../../src/modules/identity/infrastructure/prisma/prisma-user.repository';
import { Person } from '../../src/modules/identity/domain/entities/person';
import { Cpf } from '../../src/shared/domain/value-objects/cpf';
import { Email } from '../../src/shared/domain/value-objects/email';
import { TEST_DATABASE_URL, truncateAllTables } from './support/database';

const config = {
  get: () => TEST_DATABASE_URL,
} as unknown as ConfigService<EnvironmentVariables, true>;

const prisma = new PrismaService(config);
const users = new PrismaUserRepository(prisma);
const people = new PrismaPersonRepository(prisma);
const memberships = new PrismaMembershipRepository(prisma);
const refreshTokens = new PrismaRefreshTokenRepository(prisma);
const passwordResets = new PrismaPasswordResetRepository(prisma);

const NOW = new Date('2026-09-25T12:00:00Z');
const EXPIRES_AT = new Date('2026-10-25T12:00:00Z');

interface TenantContext {
  tenantId: string;
  condominiumId: string;
  personId: string;
  userId: string;
}

async function seedTenant(label: string): Promise<TenantContext> {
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
    data: { tenantId: tenant.id, fullName: `Morador ${label}` },
  });
  const user = await prisma.user.create({
    data: {
      tenantId: tenant.id,
      personId: person.id,
      email: `morador-${label}@condominio.io`,
      status: 'ACTIVE',
      passwordHash: 'hash-existente',
    },
  });

  return {
    tenantId: tenant.id,
    condominiumId: condominium.id,
    personId: person.id,
    userId: user.id,
  };
}

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await truncateAllTables(prisma);
});

describe('PrismaUserRepository', () => {
  it('encontra usuário por email sem precisar do tenant', async () => {
    const context = await seedTenant('a');

    const user = await users.findByEmail('morador-a@condominio.io');

    expect(user?.id).toBe(context.userId);
    expect(user?.tenantId).toBe(context.tenantId);
  });

  it('rejeita o mesmo email em tenants diferentes', async () => {
    const context = await seedTenant('a');
    const other = await seedTenant('b');

    await expect(
      prisma.user.create({
        data: {
          tenantId: other.tenantId,
          personId: other.personId,
          email: 'morador-a@condominio.io',
          status: 'ACTIVE',
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
    expect(context.userId).toBeDefined();
  });

  it('não devolve usuário de outro tenant por id', async () => {
    const context = await seedTenant('a');
    const other = await seedTenant('b');

    await expect(users.findByIdForTenant(context.userId, other.tenantId)).resolves.toBeNull();
    await expect(users.findByIdForTenant(context.userId, context.tenantId)).resolves.not.toBeNull();
  });

  it('persiste login e ativação', async () => {
    const context = await seedTenant('a');
    const user = User.restore(context.userId, {
      tenantId: context.tenantId,
      personId: context.personId,
      email: Email.create('morador-a@condominio.io'),
      status: UserStatus.Active,
      passwordHash: 'hash-novo',
    });
    user.recordLogin(NOW);

    await users.save(user);

    const reloaded = await users.findByIdForSession(context.userId);
    expect(reloaded?.passwordHash).toBe('hash-novo');
    expect(reloaded?.lastLoginAt).toEqual(NOW);
  });
});

describe('PrismaPersonRepository', () => {
  it('guarda hash e últimos dígitos do CPF, nunca os dígitos completos', async () => {
    const context = await seedTenant('a');
    const person = Person.restore(context.personId, {
      tenantId: context.tenantId,
      fullName: 'Maria da Silva',
      cpf: Cpf.create('529.982.247-25'),
      cpfLast4: '4725',
    });

    await people.save(person, 'hash-do-cpf');

    const row = await prisma.person.findUniqueOrThrow({ where: { id: context.personId } });
    expect(row.cpfHash).toBe('hash-do-cpf');
    expect(row.cpfLast4).toBe('4725');
    expect(JSON.stringify(row)).not.toContain('52998224725');
  });

  it('busca por hash de CPF apenas dentro do tenant', async () => {
    const context = await seedTenant('a');
    const other = await seedTenant('b');
    await prisma.person.update({
      where: { id: context.personId },
      data: { cpfHash: 'hash-compartilhado' },
    });

    await expect(
      people.findByCpfHashForTenant('hash-compartilhado', context.tenantId),
    ).resolves.not.toBeNull();
    await expect(
      people.findByCpfHashForTenant('hash-compartilhado', other.tenantId),
    ).resolves.toBeNull();
  });
});

describe('PrismaMembershipRepository', () => {
  async function createRole(condominiumId: string, name: string): Promise<string> {
    const role = await prisma.role.create({ data: { condominiumId, name } });
    return role.id;
  }

  it('salva vínculo com papéis e devolve só os ativos', async () => {
    const context = await seedTenant('a');
    const roleId = await createRole(context.condominiumId, 'sindico');
    const membership = CondominiumMembership.create({
      userId: context.userId,
      condominiumId: context.condominiumId,
      roleIds: [roleId],
    });

    await memberships.save(membership);

    const active = await memberships.findActiveByUser(context.userId);
    expect(active).toHaveLength(1);
    expect(active[0].roleIds).toEqual([roleId]);

    membership.suspend();
    await memberships.save(membership);

    await expect(memberships.findActiveByUser(context.userId)).resolves.toEqual([]);
  });

  it('substitui os papéis do vínculo ao salvar', async () => {
    const context = await seedTenant('a');
    const first = await createRole(context.condominiumId, 'sindico');
    const second = await createRole(context.condominiumId, 'porteiro');
    const membership = CondominiumMembership.create({
      userId: context.userId,
      condominiumId: context.condominiumId,
      roleIds: [first],
    });
    await memberships.save(membership);

    membership.removeRole(first);
    membership.assignRole(second);
    await memberships.save(membership);

    const reloaded = await memberships.findForUserAndCondominium(
      context.userId,
      context.condominiumId,
    );
    expect(reloaded?.roleIds).toEqual([second]);
  });
});

describe('PrismaRefreshTokenRepository', () => {
  function issue(context: TenantContext, tokenHash: string): RefreshToken {
    return RefreshToken.issue({
      userId: context.userId,
      tokenHash,
      expiresAt: EXPIRES_AT,
      createdAt: NOW,
    });
  }

  it('guarda e encontra por hash', async () => {
    const context = await seedTenant('a');
    const token = issue(context, 'hash-1');

    await refreshTokens.save(token);

    const found = await refreshTokens.findByHash('hash-1');
    expect(found?.id).toBe(token.id);
    expect(found?.familyId).toBe(token.familyId);
  });

  it('rejeita dois tokens com o mesmo hash', async () => {
    const context = await seedTenant('a');
    await refreshTokens.save(issue(context, 'hash-1'));

    await expect(refreshTokens.save(issue(context, 'hash-1'))).rejects.toMatchObject({
      code: 'P2002',
    });
  });

  it('rotaciona revogando o anterior e criando o substituto', async () => {
    const context = await seedTenant('a');
    const previous = issue(context, 'hash-1');
    await refreshTokens.save(previous);

    const next = previous.rotate({ tokenHash: 'hash-2', expiresAt: EXPIRES_AT, at: NOW });
    await refreshTokens.saveRotation(previous, next);

    const reloadedPrevious = await refreshTokens.findByHash('hash-1');
    const reloadedNext = await refreshTokens.findByHash('hash-2');

    expect(reloadedPrevious?.revokedAt).toEqual(NOW);
    expect(reloadedPrevious?.replacedByTokenId).toBe(next.id);
    expect(reloadedNext?.isActive(NOW)).toBe(true);
    expect(reloadedNext?.familyId).toBe(previous.familyId);
  });

  it('continua encontrando token revogado, que é como o reuso é detectado', async () => {
    const context = await seedTenant('a');
    const token = issue(context, 'hash-1');
    await refreshTokens.save(token);
    await refreshTokens.revokeFamily(token.familyId, NOW);

    const found = await refreshTokens.findByHash('hash-1');
    expect(found).not.toBeNull();
    expect(found?.isActive(NOW)).toBe(false);
  });

  it('revoga a família inteira sem tocar em outras sessões', async () => {
    const context = await seedTenant('a');
    const first = issue(context, 'hash-1');
    const second = first.rotate({ tokenHash: 'hash-2', expiresAt: EXPIRES_AT, at: NOW });
    const otherSession = issue(context, 'hash-3');
    await refreshTokens.save(first);
    await refreshTokens.saveRotation(first, second);
    await refreshTokens.save(otherSession);

    await refreshTokens.revokeFamily(first.familyId, NOW);

    await expect(refreshTokens.findByHash('hash-2')).resolves.toMatchObject({
      revokedAt: NOW,
    });
    const untouched = await refreshTokens.findByHash('hash-3');
    expect(untouched?.isActive(NOW)).toBe(true);
  });

  it('revoga todas as sessões do usuário sem tocar nas de outra pessoa', async () => {
    const owner = await seedTenant('a');
    const other = await seedTenant('b');
    await refreshTokens.save(issue(owner, 'hash-1'));
    await refreshTokens.save(issue(owner, 'hash-2'));
    await refreshTokens.save(issue(other, 'hash-3'));

    await refreshTokens.revokeAllForUser(owner.userId, NOW);

    await expect(refreshTokens.findByHash('hash-1')).resolves.toMatchObject({ revokedAt: NOW });
    await expect(refreshTokens.findByHash('hash-2')).resolves.toMatchObject({ revokedAt: NOW });
    const untouched = await refreshTokens.findByHash('hash-3');
    expect(untouched?.isActive(NOW)).toBe(true);
  });
});

describe('PrismaPasswordResetRepository', () => {
  const reset = (userId: string, tokenHash: string, createdAt = NOW) =>
    PasswordReset.issue({
      userId,
      tokenHash,
      createdAt,
      expiresAt: new Date(createdAt.getTime() + 3_600_000),
    });

  it('o pedido novo encerra os abertos do mesmo usuário, sem tocar nos de outro', async () => {
    const owner = await seedTenant('a');
    const other = await seedTenant('b');
    await passwordResets.saveReplacingOpen(reset(owner.userId, 'reset-1'));
    await passwordResets.saveReplacingOpen(reset(other.userId, 'reset-outro'));
    const later = new Date(NOW.getTime() + 60_000);
    await passwordResets.saveReplacingOpen(reset(owner.userId, 'reset-2', later));

    const first = await passwordResets.findByTokenHash('reset-1');
    expect(first?.usedAt).toEqual(later);
    expect(first?.isUsableAt(later)).toBe(false);
    expect((await passwordResets.findByTokenHash('reset-2'))?.isUsableAt(later)).toBe(true);
    expect((await passwordResets.findByTokenHash('reset-outro'))?.isUsableAt(later)).toBe(true);
    await expect(passwordResets.countCreatedSince(owner.userId, NOW)).resolves.toBe(2);
    await expect(passwordResets.countCreatedSince(owner.userId, later)).resolves.toBe(1);
  });

  it('só o primeiro uso do link vale, mesmo com dois envios ao mesmo tempo', async () => {
    const owner = await seedTenant('a');
    await passwordResets.saveReplacingOpen(reset(owner.userId, 'reset-unico'));
    const first = await passwordResets.findByTokenHash('reset-unico');
    const second = await passwordResets.findByTokenHash('reset-unico');
    first?.use(NOW);
    second?.use(NOW);

    const results = await Promise.allSettled([
      passwordResets.markUsed(first as PasswordReset),
      passwordResets.markUsed(second as PasswordReset),
    ]);

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((result) => result.status === 'rejected');
    expect((rejected as PromiseRejectedResult).reason).toBeInstanceOf(PasswordResetInvalidError);
  });
});
