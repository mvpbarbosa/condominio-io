import type { ConfigService } from '@nestjs/config';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { EnvironmentVariables } from '../../src/core/config/env.validation';
import { PrismaTransactionRunner } from '../../src/core/database/prisma-transaction-runner';
import { PrismaService } from '../../src/core/database/prisma.service';
import { CreateCondominiumUseCase } from '../../src/modules/condominium/application/use-cases/create-condominium.use-case';
import { Block } from '../../src/modules/condominium/domain/entities/block';
import { Unit } from '../../src/modules/condominium/domain/entities/unit';
import { IdentityRoleProvisioner } from '../../src/modules/condominium/infrastructure/identity-role-provisioner';
import { PrismaBlockRepository } from '../../src/modules/condominium/infrastructure/prisma/prisma-block.repository';
import { PrismaCondominiumRepository } from '../../src/modules/condominium/infrastructure/prisma/prisma-condominium.repository';
import { PrismaTenantRepository } from '../../src/modules/condominium/infrastructure/prisma/prisma-tenant.repository';
import { PrismaUnitRepository } from '../../src/modules/condominium/infrastructure/prisma/prisma-unit.repository';
import { PrismaRoleRepository } from '../../src/modules/identity/infrastructure/prisma/prisma-role.repository';
import {
  ALL_PERMISSION_KEYS,
  DEFAULT_CONDOMINIUM_ROLES,
  SYSTEM_ROLES,
} from '../../src/modules/identity/domain/permissions';
import { TEST_DATABASE_URL, truncateAllTables } from './support/database';

const config = {
  get: () => TEST_DATABASE_URL,
} as unknown as ConfigService<EnvironmentVariables, true>;

const prisma = new PrismaService(config);
const condominiums = new PrismaCondominiumRepository(prisma);
const blocks = new PrismaBlockRepository(prisma);
const units = new PrismaUnitRepository(prisma);
const tenants = new PrismaTenantRepository(prisma);
const roles = new PrismaRoleRepository(prisma);
const transaction = new PrismaTransactionRunner(prisma);
const provisioner = new IdentityRoleProvisioner(roles);
const createCondominium = new CreateCondominiumUseCase(
  condominiums,
  tenants,
  provisioner,
  transaction,
);

const ADDRESS = {
  street: 'Rua das Palmeiras',
  number: '1000',
  district: 'Centro',
  city: 'São Paulo',
  state: 'SP',
  zipCode: '01311000',
};

async function seedPermissions(): Promise<void> {
  await prisma.permission.createMany({
    data: ALL_PERMISSION_KEYS.map((key) => ({ key })),
    skipDuplicates: true,
  });
}

async function createTenant(label: string, status = 'ACTIVE'): Promise<string> {
  const tenant = await prisma.tenant.create({
    data: { name: `Tenant ${label}`, status: status as 'ACTIVE' },
  });
  return tenant.id;
}

function command(tenantId: string, document = '11222333000181') {
  return {
    tenantId,
    name: 'Residencial Boa Vista',
    legalName: 'Condomínio Residencial Boa Vista LTDA',
    document,
    address: ADDRESS,
  };
}

describe('condomínio no Postgres', () => {
  beforeEach(async () => {
    await truncateAllTables(prisma);
    await seedPermissions();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('cria condomínio com endereço em jsonb e recupera o value object', async () => {
    const tenantId = await createTenant('a');

    const created = await createCondominium.execute(command(tenantId));
    const found = await condominiums.findByIdForTenant(created.id, tenantId);

    expect(found?.name).toBe('Residencial Boa Vista');
    expect(found?.document.digits).toBe('11222333000181');
    expect(found?.address.city).toBe('São Paulo');
    expect(found?.address.zipCode).toBe('01311000');
    expect(found?.settings).toEqual({});
  });

  it('não devolve condomínio de outro tenant', async () => {
    const tenantId = await createTenant('b');
    const otherTenantId = await createTenant('c');
    const created = await createCondominium.execute(command(tenantId));

    expect(await condominiums.findByIdForTenant(created.id, otherTenantId)).toBeNull();
  });

  it('cria os três papéis padrão com as permissões do catálogo', async () => {
    const tenantId = await createTenant('d');

    const created = await createCondominium.execute(command(tenantId));
    const provisioned = await roles.findByCondominium(created.id);

    expect(provisioned.map((role) => role.name).sort()).toEqual(
      [SYSTEM_ROLES.administrador, SYSTEM_ROLES.morador, SYSTEM_ROLES.sindico].sort(),
    );
    expect(provisioned.every((role) => role.isSystemDefault)).toBe(true);

    const morador = provisioned.find((role) => role.name === SYSTEM_ROLES.morador);
    expect([...(morador?.permissionKeys ?? [])].sort()).toEqual(
      [...DEFAULT_CONDOMINIUM_ROLES[SYSTEM_ROLES.morador]].sort(),
    );
  });

  it('desfaz o condomínio quando o provisionamento de papéis falha', async () => {
    const tenantId = await createTenant('e');
    const failing = new CreateCondominiumUseCase(
      condominiums,
      tenants,
      {
        provisionDefaultRoles: () => Promise.reject(new Error('falha ao criar papéis')),
      },
      transaction,
    );

    await expect(failing.execute(command(tenantId))).rejects.toThrow('falha ao criar papéis');
    expect(await prisma.condominium.count({ where: { tenantId } })).toBe(0);
  });

  it('recusa documento repetido no mesmo tenant e aceita em outro', async () => {
    const tenantId = await createTenant('f');
    const otherTenantId = await createTenant('g');
    await createCondominium.execute(command(tenantId));

    await expect(createCondominium.execute(command(tenantId))).rejects.toMatchObject({
      code: 'CONDOMINIUM_DOCUMENT_TAKEN',
    });
    await expect(createCondominium.execute(command(otherTenantId))).resolves.toBeDefined();
  });

  it('bloqueia criação em tenant suspenso', async () => {
    const tenantId = await createTenant('h', 'SUSPENDED');

    await expect(createCondominium.execute(command(tenantId))).rejects.toMatchObject({
      code: 'TENANT_NOT_ACTIVE',
    });
  });

  it('pagina, ordena e filtra unidades por bloco', async () => {
    const tenantId = await createTenant('i');
    const condominium = await createCondominium.execute(command(tenantId));
    const towerA = Block.create({ condominiumId: condominium.id, name: 'Torre A' });
    const towerB = Block.create({ condominiumId: condominium.id, name: 'Torre B' });
    await blocks.save(towerA);
    await blocks.save(towerB);
    for (const identifier of ['103', '101', '102']) {
      await units.save(
        Unit.create({ condominiumId: condominium.id, blockId: towerA.id, identifier }),
      );
    }
    await units.save(
      Unit.create({ condominiumId: condominium.id, blockId: towerB.id, identifier: '201' }),
    );

    const first = await units.findPage({ condominiumId: condominium.id }, { page: 1, limit: 2 });
    expect(first.data.map((unit) => unit.identifier)).toEqual(['101', '102']);
    expect(first.meta).toEqual({ page: 1, limit: 2, total: 4 });

    const second = await units.findPage({ condominiumId: condominium.id }, { page: 2, limit: 2 });
    expect(second.data.map((unit) => unit.identifier)).toEqual(['103', '201']);

    const descending = await units.findPage(
      { condominiumId: condominium.id },
      { page: 1, limit: 2, sort: { field: 'identifier', direction: 'desc' } },
    );
    expect(descending.data.map((unit) => unit.identifier)).toEqual(['201', '103']);

    const byBlock = await units.findPage(
      { condominiumId: condominium.id, blockId: towerB.id },
      { page: 1, limit: 20 },
    );
    expect(byBlock.data.map((unit) => unit.identifier)).toEqual(['201']);
  });

  it('enxerga identificador repetido apenas dentro do mesmo bloco', async () => {
    const tenantId = await createTenant('j');
    const condominium = await createCondominium.execute(command(tenantId));
    const tower = Block.create({ condominiumId: condominium.id, name: 'Torre A' });
    await blocks.save(tower);
    await units.save(Unit.create({ condominiumId: condominium.id, identifier: '101' }));
    await units.save(
      Unit.create({ condominiumId: condominium.id, blockId: tower.id, identifier: '101' }),
    );

    expect(await units.existsWithIdentifier(condominium.id, undefined, '101')).toBe(true);
    expect(await units.existsWithIdentifier(condominium.id, tower.id, '101')).toBe(true);
    expect(await units.existsWithIdentifier(condominium.id, undefined, '999')).toBe(false);
  });

  it('lista blocos em ordem alfabética e isola por condomínio', async () => {
    const tenantId = await createTenant('k');
    const first = await createCondominium.execute(command(tenantId));
    const second = await createCondominium.execute(command(tenantId, '11444777000161'));
    await blocks.save(Block.create({ condominiumId: first.id, name: 'Torre B' }));
    await blocks.save(Block.create({ condominiumId: first.id, name: 'Torre A' }));
    await blocks.save(Block.create({ condominiumId: second.id, name: 'Torre Z' }));

    const listed = await blocks.findByCondominium(first.id);

    expect(listed.map((block) => block.name)).toEqual(['Torre A', 'Torre B']);
  });
});
