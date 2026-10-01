import { describe, expect, it } from 'vitest';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { FixedClock } from '../../../identity/application/use-cases/identity.fixtures';
import {
  ImmediateTransactionRunner,
  RecordingEventPublisher,
} from '../../../identity/application/use-cases/invitation.fixtures';
import { Request, RequestStatus, RequestType } from '../../domain/entities/request';
import { RequestAlreadyReviewedError, RequestNotFoundError } from '../../domain/errors';
import { CreateRequestUseCase } from './create-request.use-case';
import { ListRequestsUseCase } from './list-requests.use-case';
import { InMemoryPersonDirectory, InMemoryRequestRepository } from './people.fixtures';
import { ReviewDecision, ReviewRequestUseCase } from './review-request.use-case';

const NOW = new Date('2026-09-29T12:00:00Z');

function pending(id = 'request-1', requestedByUserId = 'user-1'): Request {
  const request = Request.open({
    id,
    condominiumId: 'cond-1',
    requestedByUserId,
    type: RequestType.ResidentUpdate,
    payload: { fullName: 'Maria Souza', phone: '+5511912345678' },
    now: NOW,
  });
  request.pullDomainEvents();
  return request;
}

function reviewSetup(requests: Request[] = [pending()]) {
  const repository = new InMemoryRequestRepository(requests);
  const people = new InMemoryPersonDirectory(
    [{ id: 'person-1', tenantId: 'tenant-1', fullName: 'Maria da Silva' }],
    {},
    { 'user-1': 'person-1' },
  );
  const events = new RecordingEventPublisher();
  const transaction = new ImmediateTransactionRunner();
  const useCase = new ReviewRequestUseCase(
    repository,
    people,
    transaction,
    events,
    new FixedClock(NOW),
  );
  return { useCase, repository, people, events, transaction };
}

describe('CreateRequestUseCase', () => {
  const setup = () => {
    const repository = new InMemoryRequestRepository();
    const events = new RecordingEventPublisher();
    return {
      repository,
      events,
      useCase: new CreateRequestUseCase(repository, events, new FixedClock(NOW)),
    };
  };

  it('abre o pedido com payload normalizado e publica o evento', async () => {
    const context = setup();

    const request = await context.useCase.execute({
      condominiumId: 'cond-1',
      requestedByUserId: 'user-1',
      type: RequestType.ResidentUpdate,
      payload: { fullName: '  Maria   Souza ', phone: '(11) 91234-5678' },
    });

    expect(request.payload).toEqual({ fullName: 'Maria Souza', phone: '+5511912345678' });
    expect(context.events.published.map((event) => event.name)).toEqual(['people.request.created']);
  });

  it('recusa pedido sem nenhum campo para alterar', async () => {
    const context = setup();

    await expect(
      context.useCase.execute({
        condominiumId: 'cond-1',
        requestedByUserId: 'user-1',
        type: RequestType.ResidentUpdate,
        payload: {},
      }),
    ).rejects.toBeInstanceOf(InvalidValueError);
  });

  it('recusa telefone inválido já na abertura', async () => {
    const context = setup();

    await expect(
      context.useCase.execute({
        condominiumId: 'cond-1',
        requestedByUserId: 'user-1',
        type: RequestType.ResidentUpdate,
        payload: { phone: '123' },
      }),
    ).rejects.toBeInstanceOf(InvalidValueError);
    expect(context.repository.saved).toHaveLength(0);
  });
});

describe('ReviewRequestUseCase', () => {
  it('aprova e aplica a alteração na pessoa de quem pediu, na mesma transação', async () => {
    const context = reviewSetup();

    const request = await context.useCase.execute({
      condominiumId: 'cond-1',
      requestId: 'request-1',
      reviewerUserId: 'reviewer-1',
      decision: ReviewDecision.Approve,
    });

    expect(request.status).toBe(RequestStatus.Approved);
    expect(context.people.updates).toEqual([
      {
        personId: 'person-1',
        tenantId: 'tenant-1',
        fullName: 'Maria Souza',
        phone: '+5511912345678',
      },
    ]);
    expect(context.transaction.calls).toBe(1);
    expect(context.events.published.map((event) => event.name)).toEqual([
      'people.request.reviewed',
    ]);
  });

  it('rejeita sem tocar na pessoa', async () => {
    const context = reviewSetup();

    const request = await context.useCase.execute({
      condominiumId: 'cond-1',
      requestId: 'request-1',
      reviewerUserId: 'reviewer-1',
      decision: ReviewDecision.Reject,
    });

    expect(request.status).toBe(RequestStatus.Rejected);
    expect(context.people.updates).toHaveLength(0);
  });

  it('não revisa pedido de outro condomínio, mesmo com id válido', async () => {
    const context = reviewSetup();

    await expect(
      context.useCase.execute({
        condominiumId: 'cond-2',
        requestId: 'request-1',
        reviewerUserId: 'reviewer-1',
        decision: ReviewDecision.Approve,
      }),
    ).rejects.toBeInstanceOf(RequestNotFoundError);
  });

  it('não revisa duas vezes', async () => {
    const context = reviewSetup();
    await context.useCase.execute({
      condominiumId: 'cond-1',
      requestId: 'request-1',
      reviewerUserId: 'reviewer-1',
      decision: ReviewDecision.Reject,
    });

    await expect(
      context.useCase.execute({
        condominiumId: 'cond-1',
        requestId: 'request-1',
        reviewerUserId: 'reviewer-1',
        decision: ReviewDecision.Approve,
      }),
    ).rejects.toBeInstanceOf(RequestAlreadyReviewedError);
  });
});

describe('ListRequestsUseCase', () => {
  const setup = () => {
    const repository = new InMemoryRequestRepository([
      pending('request-1', 'user-1'),
      pending('request-2', 'user-2'),
    ]);
    const people = new InMemoryPersonDirectory(
      [{ id: 'person-1', tenantId: 'tenant-1', fullName: 'Maria da Silva' }],
      {},
      { 'user-1': 'person-1' },
    );
    return new ListRequestsUseCase(repository, people);
  };

  it('morador vê só os próprios pedidos; revisor vê todos', async () => {
    const useCase = setup();

    const own = await useCase.execute(
      { condominiumId: 'cond-1', userId: 'user-1', canReview: false },
      { page: 1, limit: 20 },
    );
    const all = await useCase.execute(
      { condominiumId: 'cond-1', userId: 'reviewer-1', canReview: true },
      { page: 1, limit: 20 },
    );

    expect(own.data.map((item) => item.request.id)).toEqual(['request-1']);
    expect(all.meta.total).toBe(2);
  });

  it('traz o nome atual de quem pediu, sem inventar nome para quem não é encontrado', async () => {
    const all = await setup().execute(
      { condominiumId: 'cond-1', userId: 'reviewer-1', canReview: true },
      { page: 1, limit: 20 },
    );
    const nameOf = (id: string) => all.data.find((item) => item.request.id === id)?.requesterName;

    expect(nameOf('request-1')).toBe('Maria da Silva');
    expect(nameOf('request-2')).toBeUndefined();
  });
});
