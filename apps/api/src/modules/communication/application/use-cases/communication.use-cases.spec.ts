import { describe, expect, it } from 'vitest';
import { FixedClock } from '../../../identity/application/use-cases/identity.fixtures';
import {
  ImmediateTransactionRunner,
  RecordingEventPublisher,
} from '../../../identity/application/use-cases/invitation.fixtures';
import { AudienceScope } from '../../domain/entities/communication';
import { AudienceTargetNotFoundError, CommunicationNotFoundError } from '../../domain/errors';
import {
  communication,
  FakeAudienceDirectory,
  InMemoryCommunicationImageRepository,
  InMemoryCommunicationRepository,
  NOW,
} from './communication.fixtures';
import {
  CreateCommunicationUseCase,
  GetCommunicationUseCase,
  ListCommunicationsUseCase,
  PublishCommunicationUseCase,
} from './communication.use-cases';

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
  it('publica sob a trava das imagens e emite o evento depois de gravar', async () => {
    const draft = communication([{ scope: AudienceScope.Condominium }], false);
    const events = new RecordingEventPublisher();
    const images = new InMemoryCommunicationImageRepository();
    const transaction = new ImmediateTransactionRunner();
    const useCase = new PublishCommunicationUseCase(
      new InMemoryCommunicationRepository([draft]),
      images,
      transaction,
      events,
      new FixedClock(NOW),
    );

    await useCase.execute({ condominiumId: 'cond-1', communicationId: draft.id });

    expect(draft.isPublished).toBe(true);
    expect(images.locks).toEqual([draft.id]);
    expect(transaction.calls).toBe(1);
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
