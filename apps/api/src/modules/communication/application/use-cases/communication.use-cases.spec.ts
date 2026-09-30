import { describe, expect, it } from 'vitest';
import type { Page, PageRequest } from '../../../../core/pagination/page';
import { toPage } from '../../../../core/pagination/page';
import { FixedClock } from '../../../identity/application/use-cases/identity.fixtures';
import { RecordingEventPublisher } from '../../../identity/application/use-cases/invitation.fixtures';
import { type Audience, AudienceScope, Communication } from '../../domain/entities/communication';
import { AudienceTargetNotFoundError, CommunicationNotFoundError } from '../../domain/errors';
import type { AudienceDirectory } from '../ports/audience-directory';
import type {
  AudienceReach,
  CommunicationFilter,
  CommunicationRepository,
} from '../ports/communication.repository';
import {
  CreateCommunicationUseCase,
  GetCommunicationUseCase,
  ListCommunicationsUseCase,
  PublishCommunicationUseCase,
} from './communication.use-cases';

const NOW = new Date('2026-09-29T12:00:00Z');

class InMemoryCommunicationRepository implements CommunicationRepository {
  lastFilter?: CommunicationFilter;

  constructor(readonly items: Communication[] = []) {}

  findByIdForCondominium(id: string, condominiumId: string): Promise<Communication | null> {
    return Promise.resolve(
      this.items.find((item) => item.id === id && item.condominiumId === condominiumId) ?? null,
    );
  }

  findPage(filter: CommunicationFilter, page: PageRequest): Promise<Page<Communication>> {
    this.lastFilter = filter;
    return Promise.resolve(toPage(this.items, this.items.length, page));
  }

  save(communication: Communication): Promise<void> {
    if (!this.items.includes(communication)) this.items.push(communication);
    return Promise.resolve();
  }
}

class FakeAudienceDirectory implements AudienceDirectory {
  constructor(
    private readonly exists = true,
    private readonly reach: AudienceReach = { userId: 'user-9', unitIds: ['unit-1'], blockIds: [] },
  ) {}

  targetsExist(): Promise<boolean> {
    return Promise.resolve(this.exists);
  }

  reachOf(): Promise<AudienceReach> {
    return Promise.resolve(this.reach);
  }
}

function communication(audiences: Audience[], published: boolean): Communication {
  const item = Communication.draft({
    condominiumId: 'cond-1',
    title: 'Aviso',
    body: 'Texto',
    audiences,
    createdBy: 'user-1',
    now: NOW,
  });
  if (published) {
    item.publish(NOW);
    item.pullDomainEvents();
  }
  return item;
}

describe('CreateCommunicationUseCase', () => {
  it('recusa destino que não é do condomínio', async () => {
    const useCase = new CreateCommunicationUseCase(
      new InMemoryCommunicationRepository(),
      new FakeAudienceDirectory(false),
      new FixedClock(NOW),
    );

    await expect(
      useCase.execute({
        condominiumId: 'cond-1',
        userId: 'user-1',
        title: 'Aviso',
        body: 'Texto',
        audiences: [{ scope: AudienceScope.Unit, targetId: 'unit-de-fora' }],
      }),
    ).rejects.toBeInstanceOf(AudienceTargetNotFoundError);
  });
});

describe('PublishCommunicationUseCase', () => {
  it('publica e emite o evento depois de gravar', async () => {
    const draft = communication([{ scope: AudienceScope.Condominium }], false);
    const events = new RecordingEventPublisher();
    const useCase = new PublishCommunicationUseCase(
      new InMemoryCommunicationRepository([draft]),
      events,
      new FixedClock(NOW),
    );

    await useCase.execute({ condominiumId: 'cond-1', communicationId: draft.id });

    expect(draft.isPublished).toBe(true);
    expect(events.published.map((event) => event.name)).toEqual(['communication.published']);
  });
});

describe('leitura de comunicados', () => {
  it('quem administra lista sem filtro de público; morador lista pelo alcance dele', async () => {
    const repository = new InMemoryCommunicationRepository();
    const useCase = new ListCommunicationsUseCase(repository, new FakeAudienceDirectory());

    await useCase.execute(
      { condominiumId: 'cond-1', userId: 'admin', canManage: true },
      { page: 1, limit: 20 },
    );
    expect(repository.lastFilter?.reach).toBeNull();

    await useCase.execute(
      { condominiumId: 'cond-1', userId: 'user-9', canManage: false },
      { page: 1, limit: 20 },
    );
    expect(repository.lastFilter?.reach?.unitIds).toEqual(['unit-1']);
  });

  it('rascunho e comunicado de outro público respondem como inexistentes ao morador', async () => {
    const draft = communication([{ scope: AudienceScope.Condominium }], false);
    const otherUnit = communication([{ scope: AudienceScope.Unit, targetId: 'unit-2' }], true);
    const mine = communication([{ scope: AudienceScope.Unit, targetId: 'unit-1' }], true);
    const useCase = new GetCommunicationUseCase(
      new InMemoryCommunicationRepository([draft, otherUnit, mine]),
      new FakeAudienceDirectory(),
    );
    const read = (communicationId: string) =>
      useCase.execute({
        condominiumId: 'cond-1',
        userId: 'user-9',
        canManage: false,
        communicationId,
      });

    await expect(read(draft.id)).rejects.toBeInstanceOf(CommunicationNotFoundError);
    await expect(read(otherUnit.id)).rejects.toBeInstanceOf(CommunicationNotFoundError);
    await expect(read(mine.id)).resolves.toBe(mine);
  });
});
