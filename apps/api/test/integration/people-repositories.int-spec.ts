import type { ConfigService } from '@nestjs/config';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { EnvironmentVariables } from '../../src/core/config/env.validation';
import { PrismaTransactionRunner } from '../../src/core/database/prisma-transaction-runner';
import { PrismaService } from '../../src/core/database/prisma.service';
import { EventEmitterDomainEventPublisher } from '../../src/core/events/event-emitter-domain-event-publisher';
import { PrismaUnitRepository } from '../../src/modules/condominium/infrastructure/prisma/prisma-unit.repository';
import { HmacCpfHasher } from '../../src/modules/identity/infrastructure/crypto/hmac-cpf-hasher';
import { PrismaPersonRepository } from '../../src/modules/identity/infrastructure/prisma/prisma-person.repository';
import { PrismaUserRepository } from '../../src/modules/identity/infrastructure/prisma/prisma-user.repository';
import { SystemClock } from '../../src/modules/identity/infrastructure/system-clock';
import { CreateResidentUseCase } from '../../src/modules/people/application/use-cases/create-resident.use-case';
import {
  ReviewDecision,
  ReviewRequestUseCase,
} from '../../src/modules/people/application/use-cases/review-request.use-case';
import { RelationType } from '../../src/modules/people/domain/entities/person-unit';
import { Request, RequestType } from '../../src/modules/people/domain/entities/request';
import { CondominiumUnitDirectory } from '../../src/modules/people/infrastructure/condominium-unit-directory';
import { IdentityPersonDirectory } from '../../src/modules/people/infrastructure/identity-person-directory';
import { PrismaPersonUnitRepository } from '../../src/modules/people/infrastructure/prisma/prisma-person-unit.repository';
import { PrismaRequestRepository } from '../../src/modules/people/infrastructure/prisma/prisma-request.repository';
import { PrismaResidentQuery } from '../../src/modules/people/infrastructure/prisma/prisma-resident.query';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { TEST_DATABASE_URL, truncateAllTables } from './support/database';

const config = {
  get: (key: string) =>
    key === 'CPF_HASH_SECRET' ? 'segredo-de-teste-com-tamanho-suficiente' : TEST_DATABASE_URL,
} as unknown as ConfigService<EnvironmentVariables, true>;

const prisma = new PrismaService(config);
const links = new PrismaPersonUnitRepository(prisma);
const residents = new PrismaResidentQuery(prisma);
const requests = new PrismaRequestRepository(prisma);
const people = new IdentityPersonDirectory(
  new PrismaPersonRepository(prisma),
  new PrismaUserRepository(prisma),
  new HmacCpfHasher(config),
);
const units = new CondominiumUnitDirectory(new PrismaUnitRepository(prisma));
const transaction = new PrismaTransactionRunner(prisma);
const events = new EventEmitterDomainEventPublisher(new EventEmitter2());
const clock = new SystemClock();
const createResident = new CreateResidentUseCase(links, people, units, transaction, events, clock);

interface Context {
  tenantId: string;
  condominiumId: string;
  unitIds: string[];
}

async function seed(label: string, unitCount = 2): Promise<Context> {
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
  const unitIds: string[] = [];
  for (let index = 1; index <= unitCount; index += 1) {
    const unit = await prisma.unit.create({
      data: { condominiumId: condominium.id, identifier: `${index}01` },
    });
    unitIds.push(unit.id);
  }
  return { tenantId: tenant.id, condominiumId: condominium.id, unitIds };
}

describe('pessoas e unidades no Postgres', () => {
  beforeEach(async () => {
    await truncateAllTables(prisma);
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('cria morador com CPF em HMAC e reaproveita a pessoa pelo CPF no mesmo tenant', async () => {
    const context = await seed('a');

    const first = await createResident.execute({
      tenantId: context.tenantId,
      condominiumId: context.condominiumId,
      timeZone: 'America/Sao_Paulo',
      fullName: 'Maria da Silva',
      unitId: context.unitIds[0],
      relationType: RelationType.Owner,
      cpf: '390.533.447-05',
    });
    const second = await createResident.execute({
      tenantId: context.tenantId,
      condominiumId: context.condominiumId,
      timeZone: 'America/Sao_Paulo',
      fullName: 'Maria da Silva',
      unitId: context.unitIds[1],
      relationType: RelationType.Owner,
      cpf: '39053344705',
    });

    expect(second.person.id).toBe(first.person.id);
    const stored = await prisma.person.findUniqueOrThrow({ where: { id: first.person.id } });
    expect(stored.cpfHash).not.toContain('39053344705');
    expect(stored.cpfLast4).toBe('4705');
    expect(await prisma.person.count({ where: { tenantId: context.tenantId } })).toBe(1);
  });

  it('bloqueia a segunda ocupação simultânea da mesma pessoa (RN-008)', async () => {
    const context = await seed('b');
    await createResident.execute({
      tenantId: context.tenantId,
      condominiumId: context.condominiumId,
      timeZone: 'America/Sao_Paulo',
      fullName: 'João Pereira',
      unitId: context.unitIds[0],
      relationType: RelationType.Resident,
      cpf: '529.982.247-25',
    });

    await expect(
      createResident.execute({
        tenantId: context.tenantId,
        condominiumId: context.condominiumId,
        timeZone: 'America/Sao_Paulo',
        fullName: 'João Pereira',
        unitId: context.unitIds[1],
        relationType: RelationType.Tenant,
        cpf: '529.982.247-25',
      }),
    ).rejects.toMatchObject({ code: 'PERSON_UNIT_CONFLICT' });
    expect(await prisma.personUnit.count()).toBe(1);
  });

  it('encerra vínculo mantendo o histórico e deixa de listá-lo como ativo', async () => {
    const context = await seed('c');
    const created = await createResident.execute({
      tenantId: context.tenantId,
      condominiumId: context.condominiumId,
      timeZone: 'America/Sao_Paulo',
      fullName: 'Ana Costa',
      unitId: context.unitIds[0],
      relationType: RelationType.Resident,
    });

    const link = await links.findActiveByPersonAndUnit(created.person.id, context.unitIds[0]);
    link?.end(new Date('2026-12-31T00:00:00Z'));
    if (link) await links.save(link);

    expect(await links.findActiveByPersonAndUnit(created.person.id, context.unitIds[0])).toBeNull();
    expect(await links.findByPerson(created.person.id)).toHaveLength(1);

    const active = await residents.findPage(
      { condominiumId: context.condominiumId, allowedUnitIds: null, includeEnded: false },
      { page: 1, limit: 20 },
    );
    const history = await residents.findPage(
      { condominiumId: context.condominiumId, allowedUnitIds: null, includeEnded: true },
      { page: 1, limit: 20 },
    );
    expect(active.meta.total).toBe(0);
    expect(history.data[0].endDate?.toISOString()).toBe('2026-12-31T00:00:00.000Z');
  });

  it('lista moradores só das unidades permitidas e só do condomínio do contexto', async () => {
    const context = await seed('d');
    const other = await seed('e', 1);
    for (const [index, name] of ['Bruno Lima', 'Carla Dias'].entries()) {
      await createResident.execute({
        tenantId: context.tenantId,
        condominiumId: context.condominiumId,
        timeZone: 'America/Sao_Paulo',
        fullName: name,
        unitId: context.unitIds[index],
        relationType: RelationType.Resident,
      });
    }
    await createResident.execute({
      tenantId: other.tenantId,
      condominiumId: other.condominiumId,
      timeZone: 'America/Sao_Paulo',
      fullName: 'Pessoa de Fora',
      unitId: other.unitIds[0],
      relationType: RelationType.Resident,
    });

    const all = await residents.findPage(
      { condominiumId: context.condominiumId, allowedUnitIds: null, includeEnded: false },
      { page: 1, limit: 20 },
    );
    const restricted = await residents.findPage(
      {
        condominiumId: context.condominiumId,
        allowedUnitIds: [context.unitIds[1]],
        includeEnded: false,
      },
      { page: 1, limit: 20 },
    );
    const asksForForbidden = await residents.findPage(
      {
        condominiumId: context.condominiumId,
        unitId: context.unitIds[0],
        allowedUnitIds: [context.unitIds[1]],
        includeEnded: false,
      },
      { page: 1, limit: 20 },
    );

    expect(all.data.map((row) => row.fullName)).toEqual(['Bruno Lima', 'Carla Dias']);
    expect(restricted.data.map((row) => row.fullName)).toEqual(['Carla Dias']);
    expect(asksForForbidden.meta.total).toBe(0);
  });

  it('aprova pedido aplicando nome e telefone na pessoa de quem pediu', async () => {
    const context = await seed('f');
    const person = await prisma.person.create({
      data: { tenantId: context.tenantId, fullName: 'Maria Antiga' },
    });
    const user = await prisma.user.create({
      data: {
        tenantId: context.tenantId,
        personId: person.id,
        email: 'maria-f@condominio.io',
        status: 'ACTIVE',
      },
    });
    const request = Request.open({
      condominiumId: context.condominiumId,
      requestedByUserId: user.id,
      type: RequestType.ResidentUpdate,
      payload: { fullName: 'Maria Nova', phone: '+5511912345678' },
    });
    await requests.save(request);
    const review = new ReviewRequestUseCase(requests, people, transaction, events, clock);

    await review.execute({
      condominiumId: context.condominiumId,
      requestId: request.id,
      reviewerUserId: user.id,
      decision: ReviewDecision.Approve,
    });

    const updated = await prisma.person.findUniqueOrThrow({ where: { id: person.id } });
    const stored = await requests.findByIdForCondominium(request.id, context.condominiumId);
    expect(updated.fullName).toBe('Maria Nova');
    expect(updated.phone).toBe('+5511912345678');
    expect(stored?.status).toBe('APPROVED');
    expect(stored?.payload).toEqual({ fullName: 'Maria Nova', phone: '+5511912345678' });
  });

  it('mantém o pedido pendente quando a aplicação da mudança falha', async () => {
    const context = await seed('g');
    const person = await prisma.person.create({
      data: { tenantId: context.tenantId, fullName: 'Pedro Alves' },
    });
    const user = await prisma.user.create({
      data: {
        tenantId: context.tenantId,
        personId: person.id,
        email: 'pedro-g@condominio.io',
        status: 'ACTIVE',
      },
    });
    const request = Request.open({
      condominiumId: context.condominiumId,
      requestedByUserId: user.id,
      type: RequestType.ResidentUpdate,
      payload: { fullName: 'Pedro Novo' },
    });
    await requests.save(request);
    const failingPeople = {
      ...people,
      findByUserId: people.findByUserId.bind(people),
      updateContact: () => Promise.reject(new Error('falha ao aplicar')),
    };
    const review = new ReviewRequestUseCase(
      requests,
      failingPeople as unknown as IdentityPersonDirectory,
      transaction,
      events,
      clock,
    );

    await expect(
      review.execute({
        condominiumId: context.condominiumId,
        requestId: request.id,
        reviewerUserId: user.id,
        decision: ReviewDecision.Approve,
      }),
    ).rejects.toThrow('falha ao aplicar');

    const stored = await requests.findByIdForCondominium(request.id, context.condominiumId);
    expect(stored?.status).toBe('PENDING');
  });

  it('pagina pedidos do mais novo para o mais antigo e filtra por autor', async () => {
    const context = await seed('h');
    const person = await prisma.person.create({
      data: { tenantId: context.tenantId, fullName: 'Autor' },
    });
    const author = await prisma.user.create({
      data: {
        tenantId: context.tenantId,
        personId: person.id,
        email: 'autor-h@condominio.io',
        status: 'ACTIVE',
      },
    });
    const otherPerson = await prisma.person.create({
      data: { tenantId: context.tenantId, fullName: 'Outro' },
    });
    const otherUser = await prisma.user.create({
      data: {
        tenantId: context.tenantId,
        personId: otherPerson.id,
        email: 'outro-h@condominio.io',
        status: 'ACTIVE',
      },
    });
    for (const [index, userId] of [author.id, author.id, otherUser.id].entries()) {
      await requests.save(
        Request.open({
          condominiumId: context.condominiumId,
          requestedByUserId: userId,
          type: RequestType.ResidentUpdate,
          payload: { fullName: `Nome ${index}` },
          now: new Date(`2026-09-2${index + 1}T12:00:00Z`),
        }),
      );
    }

    const all = await requests.findPage(
      { condominiumId: context.condominiumId },
      { page: 1, limit: 20 },
    );
    const own = await requests.findPage(
      { condominiumId: context.condominiumId, requestedByUserId: author.id },
      { page: 1, limit: 20 },
    );

    expect(all.data.map((request) => request.payload.fullName)).toEqual([
      'Nome 2',
      'Nome 1',
      'Nome 0',
    ]);
    expect(own.meta.total).toBe(2);
  });
});
