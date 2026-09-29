import { Inject, Injectable } from '@nestjs/common';
import type { Page, PageRequest } from '../../../../core/pagination/page';
import type { Request, RequestStatus } from '../../domain/entities/request';
import { REQUEST_REPOSITORY, type RequestRepository } from '../ports/request.repository';

export interface ListRequestsCommand {
  condominiumId: string;
  userId: string;
  // Revisor vê todos os pedidos do condomínio; morador, apenas os próprios.
  canReview: boolean;
  status?: RequestStatus;
}

@Injectable()
export class ListRequestsUseCase {
  constructor(@Inject(REQUEST_REPOSITORY) private readonly requests: RequestRepository) {}

  execute(command: ListRequestsCommand, page: PageRequest): Promise<Page<Request>> {
    return this.requests.findPage(
      {
        condominiumId: command.condominiumId,
        status: command.status,
        requestedByUserId: command.canReview ? undefined : command.userId,
      },
      page,
    );
  }
}
