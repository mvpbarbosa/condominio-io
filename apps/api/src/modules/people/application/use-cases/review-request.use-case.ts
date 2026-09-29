import { Inject, Injectable } from '@nestjs/common';
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from '../../../../shared/application/domain-event-publisher';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../../../shared/application/transaction-runner';
import { CLOCK, type Clock } from '../../../identity/application/ports/clock';
import { type Request, RequestType } from '../../domain/entities/request';
import { RequestNotFoundError, ResidentNotFoundError } from '../../domain/errors';
import { PERSON_DIRECTORY, type PersonDirectory } from '../ports/person-directory';
import { REQUEST_REPOSITORY, type RequestRepository } from '../ports/request.repository';

export enum ReviewDecision {
  Approve = 'approve',
  Reject = 'reject',
}

export interface ReviewRequestCommand {
  condominiumId: string;
  requestId: string;
  reviewerUserId: string;
  decision: ReviewDecision;
}

@Injectable()
export class ReviewRequestUseCase {
  constructor(
    @Inject(REQUEST_REPOSITORY) private readonly requests: RequestRepository,
    @Inject(PERSON_DIRECTORY) private readonly people: PersonDirectory,
    @Inject(TRANSACTION_RUNNER) private readonly transaction: TransactionRunner,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: ReviewRequestCommand): Promise<Request> {
    const request = await this.requests.findByIdForCondominium(
      command.requestId,
      command.condominiumId,
    );
    if (!request) {
      throw new RequestNotFoundError();
    }

    const now = this.clock.now();
    if (command.decision === ReviewDecision.Reject) {
      request.reject(command.reviewerUserId, now);
      await this.requests.save(request);
    } else {
      request.approve(command.reviewerUserId, now);
      // Aprovar sem aplicar deixaria o pedido sem efeito: a mudança e o status vão juntos.
      await this.transaction.run(async () => {
        await this.apply(request);
        await this.requests.save(request);
      });
    }

    await this.events.publishAll(request.pullDomainEvents());
    return request;
  }

  private async apply(request: Request): Promise<void> {
    if (request.type !== RequestType.ResidentUpdate) return;

    const person = await this.people.findByUserId(request.requestedByUserId);
    if (!person) {
      throw new ResidentNotFoundError();
    }
    await this.people.updateContact({
      personId: person.id,
      tenantId: person.tenantId,
      fullName: request.payload.fullName,
      phone: request.payload.phone,
    });
  }
}
