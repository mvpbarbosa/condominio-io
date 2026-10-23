import { describe, expect, it } from 'vitest';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { FixedClock } from '../../../identity/application/use-cases/identity.fixtures';
import {
  ImmediateTransactionRunner,
  RecordingEventPublisher,
} from '../../../identity/application/use-cases/invitation.fixtures';
import { RelationType } from '../../domain/entities/person-unit';
import {
  PersonUnitConflictError,
  PersonUnitNotFoundError,
  ResidentNotFoundError,
  UnitNotFoundError,
} from '../../domain/errors';
import type { PersonView } from '../ports/person-directory';
import { CreateResidentUseCase } from './create-resident.use-case';
import { FindResidentByCpfUseCase } from './find-resident-by-cpf.use-case';
import { LinkPersonToUnitUseCase } from './link-person-to-unit.use-case';
import { ListResidentsUseCase } from './list-residents.use-case';
import {
  InMemoryPersonDirectory,
  InMemoryPersonUnitRepository,
  InMemoryUnitDirectory,
  RecordingResidentQuery,
  linkFor,
} from './people.fixtures';
import { UnlinkPersonFromUnitUseCase } from './unlink-person-from-unit.use-case';

const NOW = new Date('2026-09-29T12:00:00Z');
const TZ = 'America/Sao_Paulo';
const CPF = '390.533.447-05';
const UNITS = { 'unit-1': 'cond-1', 'unit-2': 'cond-1', 'unit-9': 'cond-2' };

const maria: PersonView = { id: 'person-1', tenantId: 'tenant-1', fullName: 'Maria da Silva' };

function residentSetup(
  options: { people?: PersonView[]; byCpf?: Record<string, string>; now?: Date } = {},
) {
  const links = new InMemoryPersonUnitRepository([
    linkFor('person-1', 'unit-1', RelationType.Resident),
  ]);
  const people = new InMemoryPersonDirectory(options.people ?? [maria], options.byCpf ?? {});
  const events = new RecordingEventPublisher();
  const transaction = new ImmediateTransactionRunner();
  const clock = new FixedClock(options.now ?? NOW);
  const units = new InMemoryUnitDirectory(UNITS);
  return {
    links,
    people,
    events,
    transaction,
    create: new CreateResidentUseCase(links, people, units, transaction, events, clock),
    link: new LinkPersonToUnitUseCase(links, people, units, events, clock),
    unlink: new UnlinkPersonFromUnitUseCase(links, units, events, clock),
  };
}

const createCommand = {
  tenantId: 'tenant-1',
  condominiumId: 'cond-1',
  timeZone: TZ,
  fullName: 'João Pereira',
  unitId: 'unit-2',
  relationType: RelationType.Resident,
};

describe('CreateResidentUseCase', () => {
  it('usa o "hoje" do fuso do condomínio quando a data não vem', async () => {
    // 22h30 de 29/09 em Brasília já é 30/09 em UTC.
    const context = residentSetup({ now: new Date('2026-09-30T01:30:00Z') });

    const result = await context.create.execute(createCommand);

    expect(result.link.startDate.toISOString()).toBe('2026-09-29T00:00:00.000Z');
  });

  it('cria a pessoa e o vínculo na mesma transação e publica o evento', async () => {
    const context = residentSetup();

    const result = await context.create.execute(createCommand);

    expect(result.person.fullName).toBe('João Pereira');
    expect(result.link.unitId).toBe('unit-2');
    expect(result.link.startDate.toISOString()).toBe('2026-09-29T00:00:00.000Z');
    expect(context.transaction.calls).toBe(1);
    expect(context.events.published.map((event) => event.name)).toEqual([
      'people.person-unit.linked',
    ]);
  });

  it('reaproveita a pessoa do mesmo CPF e aplica a RN-008 a ela', async () => {
    const context = residentSetup({ byCpf: { '39053344705': 'person-1' } });

    await expect(context.create.execute({ ...createCommand, cpf: CPF })).rejects.toBeInstanceOf(
      PersonUnitConflictError,
    );
    expect(context.people.created).toHaveLength(0);
  });

  it('recusa unidade de outro condomínio, mesmo com id válido', async () => {
    const context = residentSetup();

    await expect(
      context.create.execute({ ...createCommand, unitId: 'unit-9' }),
    ).rejects.toBeInstanceOf(UnitNotFoundError);
  });

  it('valida CPF e telefone antes de qualquer escrita', async () => {
    const context = residentSetup();

    await expect(
      context.create.execute({ ...createCommand, cpf: '111.111.111-11' }),
    ).rejects.toBeInstanceOf(InvalidValueError);
    await expect(context.create.execute({ ...createCommand, phone: '123' })).rejects.toBeInstanceOf(
      InvalidValueError,
    );
    expect(context.links.saved).toHaveLength(0);
  });
});

describe('LinkPersonToUnitUseCase', () => {
  it('vincula como proprietário mesmo morando em outra unidade', async () => {
    const context = residentSetup();

    const link = await context.link.execute({
      tenantId: 'tenant-1',
      condominiumId: 'cond-1',
      timeZone: TZ,
      personId: 'person-1',
      unitId: 'unit-2',
      relationType: RelationType.Owner,
    });

    expect(link.relationType).toBe(RelationType.Owner);
    expect(context.events.published).toHaveLength(1);
  });

  it('recusa segunda ocupação simultânea (RN-008)', async () => {
    const context = residentSetup();

    await expect(
      context.link.execute({
        tenantId: 'tenant-1',
        condominiumId: 'cond-1',
        timeZone: TZ,
        personId: 'person-1',
        unitId: 'unit-2',
        relationType: RelationType.Tenant,
      }),
    ).rejects.toBeInstanceOf(PersonUnitConflictError);
  });

  it('não encontra pessoa de outro tenant', async () => {
    const context = residentSetup();

    await expect(
      context.link.execute({
        tenantId: 'tenant-2',
        condominiumId: 'cond-1',
        timeZone: TZ,
        personId: 'person-1',
        unitId: 'unit-2',
        relationType: RelationType.Owner,
      }),
    ).rejects.toBeInstanceOf(ResidentNotFoundError);
  });

  it('permite nova ocupação depois de encerrar a anterior', async () => {
    const context = residentSetup();
    await context.unlink.execute({
      condominiumId: 'cond-1',
      timeZone: TZ,
      personId: 'person-1',
      unitId: 'unit-1',
      endDate: new Date('2026-09-29T00:00:00Z'),
    });

    await expect(
      context.link.execute({
        tenantId: 'tenant-1',
        condominiumId: 'cond-1',
        timeZone: TZ,
        personId: 'person-1',
        unitId: 'unit-2',
        relationType: RelationType.Resident,
      }),
    ).resolves.toBeDefined();
  });
});

describe('UnlinkPersonFromUnitUseCase', () => {
  it('encerra o vínculo sem apagá-lo e publica o evento', async () => {
    const context = residentSetup();

    const link = await context.unlink.execute({
      condominiumId: 'cond-1',
      timeZone: TZ,
      personId: 'person-1',
      unitId: 'unit-1',
    });

    expect(link.endDate?.toISOString()).toBe('2026-09-29T00:00:00.000Z');
    expect(await context.links.findByPerson('person-1')).toHaveLength(1);
    expect(context.events.published.map((event) => event.name)).toEqual([
      'people.person-unit.unlinked',
    ]);
  });

  it('não encontra vínculo aberto para encerrar', async () => {
    const context = residentSetup();

    await expect(
      context.unlink.execute({
        condominiumId: 'cond-1',
        timeZone: TZ,
        personId: 'person-1',
        unitId: 'unit-2',
      }),
    ).rejects.toBeInstanceOf(PersonUnitNotFoundError);
  });
});

describe('ListResidentsUseCase', () => {
  it('restringe às unidades do próprio usuário quando ele não administra moradores', async () => {
    const query = new RecordingResidentQuery();
    const links = new InMemoryPersonUnitRepository([], { 'user-1': ['unit-1'] });
    const useCase = new ListResidentsUseCase(query, links);

    await useCase.execute(
      { condominiumId: 'cond-1', userId: 'user-1', canSeeAllUnits: false },
      { page: 1, limit: 20 },
    );

    expect(query.lastFilter?.allowedUnitIds).toEqual(['unit-1']);
    expect(query.lastFilter?.includeEnded).toBe(false);
  });

  it('não restringe quem administra moradores', async () => {
    const query = new RecordingResidentQuery();
    const useCase = new ListResidentsUseCase(query, new InMemoryPersonUnitRepository());

    await useCase.execute(
      { condominiumId: 'cond-1', userId: 'user-1', canSeeAllUnits: true, includeEnded: true },
      { page: 1, limit: 20 },
    );

    expect(query.lastFilter?.allowedUnitIds).toBeNull();
    expect(query.lastFilter?.includeEnded).toBe(true);
  });
});

describe('FindResidentByCpfUseCase', () => {
  const lookup = (links: ReturnType<typeof linkFor>[]) =>
    new FindResidentByCpfUseCase(
      new InMemoryPersonDirectory(
        [
          {
            id: 'person-1',
            tenantId: 'tenant-1',
            fullName: 'Maria da Silva',
            phone: '+5511987654321',
          },
        ],
        { '39053344705': 'person-1' },
      ),
      new InMemoryPersonUnitRepository(links),
      new InMemoryUnitDirectory(UNITS),
    );
  const command = { tenantId: 'tenant-1', condominiumId: 'cond-1', cpf: CPF };

  it('acha pelo CPF quem tem vínculo aberto aqui, só com as unidades deste condomínio', async () => {
    const ended = linkFor('person-1', 'unit-2', RelationType.Owner);
    ended.end(new Date('2026-06-01T00:00:00Z'));
    const useCase = lookup([
      linkFor('person-1', 'unit-1', RelationType.Resident),
      ended,
      linkFor('person-1', 'unit-9', RelationType.Owner),
    ]);

    expect(await useCase.execute(command)).toEqual({
      personId: 'person-1',
      fullName: 'Maria da Silva',
      phone: '+5511987654321',
      units: [{ unitId: 'unit-1', identifier: 'unit-1', relationType: RelationType.Resident }],
    });
  });

  it('quem só tem vínculo em outro condomínio do tenant responde como inexistente', async () => {
    const useCase = lookup([linkFor('person-1', 'unit-9', RelationType.Resident)]);

    await expect(useCase.execute(command)).rejects.toBeInstanceOf(ResidentNotFoundError);
  });

  it('CPF sem cadastro responde como inexistente, e CPF inválido é recusado', async () => {
    const useCase = lookup([linkFor('person-1', 'unit-1', RelationType.Resident)]);

    await expect(useCase.execute({ ...command, cpf: '529.982.247-25' })).rejects.toBeInstanceOf(
      ResidentNotFoundError,
    );
    await expect(useCase.execute({ ...command, cpf: '123' })).rejects.toBeInstanceOf(
      InvalidValueError,
    );
  });
});
