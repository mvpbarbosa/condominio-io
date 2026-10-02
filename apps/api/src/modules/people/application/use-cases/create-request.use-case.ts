import { Inject, Injectable } from '@nestjs/common';
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from '../../../../shared/application/domain-event-publisher';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { Phone } from '../../../../shared/domain/value-objects/phone';
import { CLOCK, type Clock } from '../../../identity/application/ports/clock';
import { Request, RequestType, type ResidentUpdatePayload } from '../../domain/entities/request';
import { REQUEST_REPOSITORY, type RequestRepository } from '../ports/request.repository';

export interface CreateRequestCommand {
  condominiumId: string;
  requestedByUserId: string;
  type: RequestType;
  payload: ResidentUpdatePayload;
}

const MAX_NAME_LENGTH = 120;

// O payload é validado na abertura, e não só na aprovação: quem revisa precisa ver um pedido que
// dá para aplicar.
function normalizeResidentUpdate(payload: ResidentUpdatePayload): ResidentUpdatePayload {
  const fullName = payload.fullName?.trim().replace(/\s+/g, ' ');
  if (fullName !== undefined && (fullName.length < 2 || fullName.length > MAX_NAME_LENGTH)) {
    throw new InvalidValueError('payload.fullName', 'tamanho fora do permitido');
  }
  const phone = payload.phone ? Phone.create(payload.phone).value : undefined;
  if (!fullName && !phone) {
    throw new InvalidValueError('payload', 'informe ao menos um campo para alterar');
  }
  return { ...(fullName ? { fullName } : {}), ...(phone ? { phone } : {}) };
}

@Injectable()
export class CreateRequestUseCase {
  constructor(
    @Inject(REQUEST_REPOSITORY) private readonly requests: RequestRepository,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: CreateRequestCommand): Promise<Request> {
    const payload =
      command.type === RequestType.ResidentUpdate
        ? normalizeResidentUpdate(command.payload)
        : command.payload;

    const request = Request.open({
      condominiumId: command.condominiumId,
      requestedByUserId: command.requestedByUserId,
      type: command.type,
      payload,
      now: this.clock.now(),
    });

    await this.requests.save(request);
    await this.events.publishAll(request.pullDomainEvents());
    return request;
  }
}
